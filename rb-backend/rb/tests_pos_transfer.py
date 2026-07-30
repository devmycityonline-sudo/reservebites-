import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model

from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.bill_services import generate_order_bill
from rb.models import Branch, Restaurant, Table
from rb.order_models import DriveThroughSettings, Order
from rb.pos_discount_services import apply_pos_bill_discount
from rb.pos_services import build_pos_line_items, create_pos_order, transfer_pos_order_table
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PosTransferTableTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='xfer_owner',
            email='xfer_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Xfer Kitchen',
            slug='xfer-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='xfer-main',
            is_active=True,
            is_primary=True,
            pos_service_charge_percent=Decimal('10'),
            pos_gst_percent=Decimal('5'),
            pos_discount_auto_limit_percent=Decimal('10'),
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
        self.table_c = Table.objects.create(
            branch=self.branch,
            table_number='C3',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Xfer Item',
            base_price=Decimal('500.00'),
            is_available=True,
            is_active=True,
        )
        self.client.force_authenticate(self.owner)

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
            guest_count=3,
        )

    def test_transfer_moves_order_and_updates_table_status(self):
        order = self._create_dine_in(self.table_a)
        original_item_count = order.items.count()
        original_subtotal = order.subtotal
        bill, _ = generate_order_bill(order)
        bill = apply_pos_bill_discount(
            bill=bill,
            user=self.owner,
            discount_type='percent',
            value=Decimal('5'),
            reason='Courtesy',
        )

        transferred = transfer_pos_order_table(
            order=order,
            new_table_id=self.table_b.id,
            user=self.owner,
        )

        self.table_a.refresh_from_db()
        self.table_b.refresh_from_db()
        bill.refresh_from_db()

        self.assertEqual(transferred.table_number, 'B2')
        self.assertEqual(transferred.items.count(), original_item_count)
        self.assertEqual(transferred.subtotal, original_subtotal)
        self.assertEqual(self.table_a.status, Table.Status.AVAILABLE)
        self.assertEqual(self.table_a.guest_count, 0)
        self.assertEqual(self.table_b.status, Table.Status.OCCUPIED)
        self.assertEqual(self.table_b.guest_count, 3)
        self.assertEqual(bill.discount_reason, 'Courtesy')
        self.assertGreater(bill.discount_amount, Decimal('0'))

    def test_transfer_endpoint_returns_updated_order(self):
        order = self._create_dine_in(self.table_a)
        response = self.client.post(
            f'/api/orders/pos/{order.id}/transfer-table/',
            {'new_table_id': self.table_b.id},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['table_number'], 'B2')

    def test_transfer_to_occupied_table_rejects_without_state_change(self):
        order_a = self._create_dine_in(self.table_a)
        self._create_dine_in(self.table_c)

        self.table_a.refresh_from_db()
        self.table_c.refresh_from_db()
        table_a_status_before = self.table_a.status
        table_c_status_before = self.table_c.status
        table_number_before = order_a.table_number

        with self.assertRaisesMessage(ValueError, 'occupied by another order'):
            transfer_pos_order_table(
                order=order_a,
                new_table_id=self.table_c.id,
                user=self.owner,
            )

        order_a.refresh_from_db()
        self.table_a.refresh_from_db()
        self.table_c.refresh_from_db()
        self.assertEqual(order_a.table_number, table_number_before)
        self.assertEqual(self.table_a.status, table_a_status_before)
        self.assertEqual(self.table_c.status, table_c_status_before)

    def test_transfer_endpoint_rejects_occupied_destination(self):
        order_a = self._create_dine_in(self.table_a)
        self._create_dine_in(self.table_c)

        response = self.client.post(
            f'/api/orders/pos/{order_a.id}/transfer-table/',
            {'new_table_id': self.table_c.id},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('occupied', response.data['message'].lower())

        order_a.refresh_from_db()
        self.table_a.refresh_from_db()
        self.assertEqual(order_a.table_number, 'A1')
        self.assertEqual(self.table_a.status, Table.Status.OCCUPIED)
