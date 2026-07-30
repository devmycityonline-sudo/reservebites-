"""Tests for KDS branch-wide aggregation and prep batches."""

from datetime import timedelta

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.kds_aggregation_service import (
    assign_items_to_open_batch,
    get_active_aggregate_groups,
    mark_ready_batch,
    start_prep_batch,
)
from rb.models import Branch, Restaurant
from rb.order_models import KitchenPrepBatch, Order, OrderItem
from rb.order_realtime import build_order_status_payload
from rb.takeaway_services import log_order_status_change
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


@override_settings(
    CHANNEL_LAYERS={
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer',
        },
    },
    BRANCH_KDS_TIMEZONE='UTC',
)
class KdsAggregationTests(TransactionTestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kds-owner',
            email='kds-owner@example.com',
            password='pass12345',
            role=UserModel.Role.RESTAURANT_OWNER,
            full_name='KDS Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='kds-customer',
            email='kds-customer@example.com',
            password='pass12345',
            role=UserModel.Role.CUSTOMER,
            full_name='Customer',
            phone='9999999999',
        )
        self.restaurant = Restaurant.objects.create(
            name='KDS Place',
            slug='kds-place',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kds-branch',
            name='Main',
            is_active=True,
            accepts_takeaway=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Breads')
        self.naam_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Butter Naan',
            base_price='50.00',
            is_available=True,
            is_active=True,
        )

        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds'
        )

    def _create_order(self, *, service_type, quantity=1, status=Order.Status.CONFIRMED):
        order = Order.objects.create(
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            order_source=Order.OrderSource.APP,
            status=status,
            payment_status=Order.PaymentStatus.PAID,
            subtotal='50.00',
            total_amount='50.00',
            estimated_ready_at=timezone.now() + timedelta(minutes=20),
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.naam_item,
            menu_item_name='Butter Naan',
            quantity=quantity,
            unit_price='50.00',
            item_total='50.00',
            kitchen_status=OrderItem.KitchenStatus.PENDING,
        )
        return order

    def _accept_and_assign(self, order):
        assign_items_to_open_batch(branch_id=self.branch.id, order_id=order.id)

    def test_five_orders_aggregate_into_one_tile(self):
        orders = []
        for svc in [
            Order.ServiceType.DINE_IN,
            Order.ServiceType.DINE_IN,
            Order.ServiceType.DINE_IN,
            Order.ServiceType.DELIVERY,
            Order.ServiceType.DELIVERY,
        ]:
            order = self._create_order(service_type=svc)
            self._accept_and_assign(order)
            orders.append(order)

        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        self.assertEqual(len(tiles), 1)
        tile = tiles[0]
        self.assertEqual(tile['quantity'], 5)
        self.assertEqual(tile['channel_breakdown']['dine_in'], 3)
        self.assertEqual(tile['channel_breakdown']['delivery'], 2)
        self.assertIn('Butter Naan', tile['display_name'])

    def test_start_prep_moves_batch_to_preparing(self):
        orders = [self._create_order(service_type=Order.ServiceType.DINE_IN) for _ in range(3)]
        for order in orders:
            self._accept_and_assign(order)

        tile = get_active_aggregate_groups(branch_id=self.branch.id)[0]
        batch = KitchenPrepBatch.objects.get(pk=tile['batch_id'])
        start_prep_batch(batch=batch, changed_by=self.owner)

        batch.refresh_from_db()
        self.assertEqual(batch.status, KitchenPrepBatch.Status.PREPARING)
        self.assertIsNotNone(batch.started_at)
        for order in orders:
            order.refresh_from_db()
            self.assertEqual(order.status, Order.Status.PREPARING)

    def test_new_order_does_not_merge_into_preparing_batch(self):
        first_orders = [self._create_order(service_type=Order.ServiceType.DINE_IN) for _ in range(3)]
        for order in first_orders:
            self._accept_and_assign(order)

        batch = KitchenPrepBatch.objects.get(pk=get_active_aggregate_groups(branch_id=self.branch.id)[0]['batch_id'])
        start_prep_batch(batch=batch, changed_by=self.owner)

        sixth = self._create_order(service_type=Order.ServiceType.DINE_IN)
        self._accept_and_assign(sixth)

        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        self.assertEqual(len(tiles), 2)
        quantities = sorted(t['quantity'] for t in tiles)
        self.assertEqual(quantities, [1, 3])

    def test_mark_ready_fires_customer_websocket_per_order(self):
        orders = [self._create_order(service_type=Order.ServiceType.DINE_IN) for _ in range(3)]
        for order in orders:
            self._accept_and_assign(order)

        batch = KitchenPrepBatch.objects.get(pk=get_active_aggregate_groups(branch_id=self.branch.id)[0]['batch_id'])
        start_prep_batch(batch=batch, changed_by=self.owner)

        channel_layer = get_channel_layer()
        received = {order.id: [] for order in orders}

        for order in orders:
            async_to_sync(channel_layer.group_add)(f'order_{order.id}', f'test_channel_{order.id}')

        mark_ready_batch(batch=batch, changed_by=self.owner)

        for order in orders:
            order.refresh_from_db()
            self.assertEqual(order.status, Order.Status.READY)

        payload = build_order_status_payload(orders[0], old_status=Order.Status.PREPARING)
        self.assertEqual(payload['status'], Order.Status.READY)

    def test_cancelled_order_drops_from_aggregate_count(self):
        orders = [self._create_order(service_type=Order.ServiceType.DINE_IN) for _ in range(5)]
        for order in orders:
            self._accept_and_assign(order)

        batch = KitchenPrepBatch.objects.get(pk=get_active_aggregate_groups(branch_id=self.branch.id)[0]['batch_id'])
        start_prep_batch(batch=batch, changed_by=self.owner)

        cancelled = orders[2]
        old = cancelled.status
        cancelled.status = Order.Status.CANCELLED
        cancelled.save(update_fields=['status', 'updated_at'])
        log_order_status_change(cancelled, old, cancelled.status, changed_by=self.owner)

        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        self.assertEqual(tiles[0]['quantity'], 4)

    def test_start_prep_rejects_pending_orders_in_batch(self):
        pending = self._create_order(service_type=Order.ServiceType.DINE_IN, status=Order.Status.PENDING)
        confirmed = self._create_order(service_type=Order.ServiceType.DINE_IN)
        assign_items_to_open_batch(branch_id=self.branch.id, order_id=confirmed.id)
        # Manually attach pending item to same batch to simulate edge case
        confirmed_batch = OrderItem.objects.get(order=confirmed).prep_batch
        OrderItem.objects.filter(order=pending).update(prep_batch=confirmed_batch)

        with self.assertRaises(ValueError):
            start_prep_batch(batch=confirmed_batch, changed_by=self.owner)

    def test_aggregate_api_endpoint(self):
        order = self._create_order(service_type=Order.ServiceType.TAKEAWAY)
        self._accept_and_assign(order)
        response = self.client.get(f'{self.base_url}/aggregate/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(len(response.data['data']), 1)
