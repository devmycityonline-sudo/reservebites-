import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory
from rb.models import Branch, Restaurant, Table
from rb.order_models import Order
from rb.pos_services import (
    build_pos_line_items,
    create_pos_order,
    sync_branch_table_statuses_from_pos_orders,
)
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class TableStatusPosSyncTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='sync_owner',
            email='sync_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Sync Kitchen',
            slug='sync-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='sync-main',
            is_active=True,
            is_primary=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='4',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Sync Burger',
            base_price=Decimal('120.00'),
            is_available=True,
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.tables_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )

    def _create_open_dine_in(self):
        lines = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        return create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=lines,
            idempotency_key=str(uuid.uuid4()),
            table_id=self.table.id,
            guest_count=2,
        )

    def test_sync_heals_available_table_with_open_order(self):
        order = self._create_open_dine_in()
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.OCCUPIED)

        # Simulate drift (e.g. manual DB edit / old release bug).
        Table.objects.filter(pk=self.table.pk).update(
            status=Table.Status.AVAILABLE,
            guest_count=0,
        )
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)
        self.assertTrue(
            Order.objects.filter(pk=order.pk).exclude(payment_status=Order.PaymentStatus.PAID).exists()
        )

        updated = sync_branch_table_statuses_from_pos_orders(self.branch)
        self.assertEqual(updated, 1)
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.OCCUPIED)

    def test_sync_frees_occupied_table_without_open_order(self):
        self.table.status = Table.Status.OCCUPIED
        self.table.guest_count = 3
        self.table.save(update_fields=['status', 'guest_count'])

        updated = sync_branch_table_statuses_from_pos_orders(self.branch)
        self.assertEqual(updated, 1)
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)
        self.assertEqual(self.table.guest_count, 0)

    def test_tables_list_heals_and_returns_occupied(self):
        self._create_open_dine_in()
        Table.objects.filter(pk=self.table.pk).update(status=Table.Status.AVAILABLE)

        response = self.client.get(self.tables_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = response.data['data']
        match = next(row for row in rows if row['table_number'] == '4')
        self.assertEqual(match['status'], 'occupied')
        self.assertEqual(match['display_status'], 'occupied')
        self.assertIsNotNone(match['active_order'])
        self.assertEqual(match['active_order']['table_number'], '4')
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.OCCUPIED)

    def test_cannot_mark_available_while_open_order_exists(self):
        self._create_open_dine_in()
        self.table.refresh_from_db()
        response = self.client.patch(
            f'{self.tables_url}{self.table.id}/status/',
            {'status': 'available', 'version': self.table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.OCCUPIED)
