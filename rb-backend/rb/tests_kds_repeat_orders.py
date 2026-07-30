"""Regression tests for KDS repeat-order flows (QR rounds + POS amend)."""

import uuid
from decimal import Decimal

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.kds_aggregation_service import assign_items_to_open_batch, get_active_aggregate_groups
from rb.kds_realtime import branch_kds_group_name
from rb.models import Branch, Restaurant, RestaurantStaff, Table
from rb.order_amend_services import amend_pos_order
from rb.order_models import Order, OrderItem
from rb.pos_services import build_pos_line_items, create_pos_order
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
class KdsRepeatOrderTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kds-repeat-owner',
            email='kds-repeat-owner@example.com',
            password='pass12345',
            role=UserModel.Role.RESTAURANT_OWNER,
            full_name='Repeat Owner',
        )
        self.staff_user = UserModel.objects.create_user(
            username='kds-repeat-staff',
            email='kds-repeat-staff@example.com',
            password='pass12345',
            role=UserModel.Role.RESTAURANT_STAFF,
            full_name='Repeat Staff',
        )
        self.customer = UserModel.objects.create_user(
            username='kds-repeat-customer',
            email='kds-repeat-customer@example.com',
            password='pass12345',
            role=UserModel.Role.CUSTOMER,
            full_name='Repeat Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Repeat Kitchen',
            slug='repeat-kitchen',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='repeat-main',
            name='Main',
            is_active=True,
            accepts_takeaway=True,
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
            permissions={'kds': True, 'orders': True},
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T5',
            capacity=4,
            status=Table.Status.OCCUPIED,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Butter Chicken',
            base_price=Decimal('250.00'),
            is_available=True,
            is_active=True,
        )

        staff_token = RefreshToken.for_user(self.staff_user)
        self.staff_client = APIClient()
        self.staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')

        self.kds_base = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds'
        )

    def _create_dine_order(self, *, order_number: str, status_value: str):
        return Order.objects.create(
            order_number=order_number,
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.APP,
            status=status_value,
            payment_status=Order.PaymentStatus.PENDING,
            subtotal=Decimal('250.00'),
            total_amount=Decimal('250.00'),
            table_number='T5',
        )

    def _create_pos_order(self, *, status_value=Order.Status.PREPARING):
        line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            table_id=self.table.id,
        )
        order.status = status_value
        order.save(update_fields=['status', 'updated_at'])
        return order

    def test_item_status_advance_does_not_bleed_across_table_rounds(self):
        round_one = self._create_dine_order(
            order_number='RB-ROUND-1',
            status_value=Order.Status.READY,
        )
        round_one_item = OrderItem.objects.create(
            order=round_one,
            menu_item=self.menu_item,
            menu_item_name='Butter Chicken',
            quantity=1,
            unit_price=Decimal('250.00'),
            item_total=Decimal('250.00'),
            kitchen_status=OrderItem.KitchenStatus.SERVED,
        )

        round_two = self._create_dine_order(
            order_number='RB-ROUND-2',
            status_value=Order.Status.PREPARING,
        )
        round_two_item = OrderItem.objects.create(
            order=round_two,
            menu_item=self.menu_item,
            menu_item_name='Butter Chicken',
            quantity=1,
            unit_price=Decimal('250.00'),
            item_total=Decimal('250.00'),
            kitchen_status=OrderItem.KitchenStatus.PENDING,
        )

        response = self.staff_client.patch(
            f'{self.kds_base}/items/{round_two_item.id}/status/',
            {
                'kitchen_status': OrderItem.KitchenStatus.PREPARING,
                'table_number': 'T5',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        round_one_item.refresh_from_db()
        round_two_item.refresh_from_db()
        self.assertEqual(round_one_item.kitchen_status, OrderItem.KitchenStatus.SERVED)
        self.assertEqual(round_two_item.kitchen_status, OrderItem.KitchenStatus.PREPARING)

    def test_amend_ready_pos_order_regresses_to_preparing(self):
        order = self._create_pos_order(status_value=Order.Status.READY)
        OrderItem.objects.filter(order=order).update(
            kitchen_status=OrderItem.KitchenStatus.READY,
        )

        result = amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )

        order = result['order']
        self.assertEqual(order.status, Order.Status.PREPARING)
        pending_items = order.items.filter(
            item_status=OrderItem.ItemStatus.ACTIVE,
            kitchen_status=OrderItem.KitchenStatus.PENDING,
        )
        self.assertEqual(pending_items.count(), 1)

    def test_amend_ready_order_adds_items_to_aggregate_strip(self):
        order = self._create_pos_order(status_value=Order.Status.READY)
        OrderItem.objects.filter(order=order).update(
            kitchen_status=OrderItem.KitchenStatus.READY,
        )

        amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.menu_item.id, 'quantity': 2, 'addon_ids': []}],
        )

        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        self.assertEqual(len(tiles), 1)
        self.assertGreaterEqual(tiles[0]['quantity'], 2)

    def test_amend_broadcasts_order_amended_kds_event(self):
        order = self._create_pos_order(status_value=Order.Status.PREPARING)
        channel_layer = get_channel_layer()
        group = branch_kds_group_name(
            restaurant_id=self.restaurant.id,
            branch_id=self.branch.id,
        )
        channel_name = 'test_kds_repeat_channel'
        async_to_sync(channel_layer.group_add)(group, channel_name)

        amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )

        message = async_to_sync(channel_layer.receive)(channel_name)
        payload = message['payload']
        self.assertEqual(payload['event'], 'order_amended')
        self.assertEqual(payload['order_id'], order.id)
        self.assertEqual(payload['amend_number'], 1)
        self.assertIsNotNone(payload.get('aggregates'))

    def test_amend_api_endpoint_regresses_ready_order(self):
        order = self._create_pos_order(status_value=Order.Status.READY)
        OrderItem.objects.filter(order=order).update(
            kitchen_status=OrderItem.KitchenStatus.READY,
        )

        response = self.owner_client.post(
            f'/api/orders/{order.id}/amend/',
            {
                'add_items': [
                    {'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []},
                ],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['order']['status'], Order.Status.PREPARING)
        self.assertEqual(response.data['data']['amend_number'], 1)

    def test_assign_items_to_open_batch_includes_ready_order_pending_items(self):
        order = self._create_pos_order(status_value=Order.Status.READY)
        OrderItem.objects.filter(order=order).update(
            kitchen_status=OrderItem.KitchenStatus.READY,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name='Butter Chicken',
            quantity=1,
            unit_price=Decimal('250.00'),
            item_total=Decimal('250.00'),
            kitchen_status=OrderItem.KitchenStatus.PENDING,
        )

        assigned = assign_items_to_open_batch(branch_id=self.branch.id, order_id=order.id)
        self.assertGreaterEqual(assigned, 1)
        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        self.assertEqual(len(tiles), 1)
