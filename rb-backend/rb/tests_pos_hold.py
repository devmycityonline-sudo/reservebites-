import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model

from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.bill_services import generate_order_bill
from rb.models import Branch, Restaurant, Table
from rb.order_models import DriveThroughSettings, Order
from rb.pos_services import (
    build_pos_line_items,
    create_pos_order,
    hold_pos_order,
    recall_pos_order,
)
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PosHoldRecallTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='hold_owner',
            email='hold_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Hold Kitchen',
            slug='hold-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='hold-main',
            is_active=True,
            is_primary=True,
        )
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        self.table_a = Table.objects.create(
            branch=self.branch,
            table_number='A1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        self.table_b = Table.objects.create(
            branch=self.branch,
            table_number='B2',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Hold Burger',
            base_price=Decimal('120.00'),
            is_available=True,
            is_active=True,
        )

    def _line_items(self):
        return build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 2, 'addon_ids': []}],
        )

    def _create_dine_in(self, table):
        return create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=self._line_items(),
            idempotency_key=str(uuid.uuid4()),
            table_id=table.id,
            guest_count=2,
        )

    def test_hold_on_create_does_not_occupy_table(self):
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=self._line_items(),
            idempotency_key=str(uuid.uuid4()),
            table_id=self.table_a.id,
            guest_count=2,
            hold_on_create=True,
        )
        self.table_a.refresh_from_db()
        self.assertTrue(order.is_held)
        self.assertEqual(self.table_a.status, Table.Status.AVAILABLE)

    def test_hold_existing_order_releases_table(self):
        order = self._create_dine_in(self.table_a)
        self.table_a.refresh_from_db()
        self.assertEqual(self.table_a.status, Table.Status.OCCUPIED)

        hold_pos_order(order=order, user=self.owner)
        self.table_a.refresh_from_db()
        order.refresh_from_db()
        self.assertTrue(order.is_held)
        self.assertEqual(self.table_a.status, Table.Status.AVAILABLE)

    def test_recall_restores_table_and_items(self):
        order = self._create_dine_in(self.table_a)
        hold_pos_order(order=order, user=self.owner)

        recalled = recall_pos_order(order=order, user=self.owner)
        self.table_a.refresh_from_db()
        self.assertFalse(recalled.is_held)
        self.assertEqual(self.table_a.status, Table.Status.OCCUPIED)
        self.assertEqual(recalled.items.count(), 1)
        self.assertEqual(recalled.items.first().quantity, 2)

    def test_cannot_hold_after_bill_generated(self):
        order = self._create_dine_in(self.table_a)
        generate_order_bill(order)
        with self.assertRaisesMessage(ValueError, 'bill'):
            hold_pos_order(order=order, user=self.owner)

    def test_held_orders_list_endpoint(self):
        order = self._create_dine_in(self.table_a)
        hold_pos_order(order=order, user=self.owner)

        self.client.force_authenticate(self.owner)
        response = self.client.get('/api/orders/pos/held/', {'branch': self.branch.id})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['success'])
        self.assertEqual(len(response.data['data']), 1)
        self.assertEqual(response.data['data'][0]['order_number'], order.order_number)
        self.assertEqual(response.data['data'][0]['item_count'], 2)
