import uuid
from decimal import Decimal

from django.contrib.auth.hashers import make_password
from django.contrib.auth import get_user_model

from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.bill_services import generate_order_bill
from rb.models import Branch, Restaurant, Table
from rb.order_models import Bill, DriveThroughSettings, Order
from rb.pos_discount_services import apply_pos_bill_discount
from rb.pos_services import build_pos_line_items, create_pos_order

User = get_user_model()


class PosDiscountTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='disc_owner',
            email='disc_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Disc Kitchen',
            slug='disc-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='disc-main',
            is_active=True,
            is_primary=True,
            pos_service_charge_percent=Decimal('10'),
            pos_gst_percent=Decimal('5'),
            pos_discount_auto_limit_percent=Decimal('10'),
            pos_manager_pin=make_password('4321'),
        )
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Disc Item',
            base_price=Decimal('1000.00'),
            is_available=True,
            is_active=True,
        )
        line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        self.order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            table_id=self.table.id,
        )
        self.bill, _ = generate_order_bill(self.order)
        self.client.force_authenticate(self.owner)

    def _expected_pre_discount_total(self):
        subtotal = Decimal('1000.00')
        service = Decimal('100.00')
        gst = Decimal('55.00')
        return subtotal + service + gst

    def test_small_percent_discount_without_pin(self):
        bill = apply_pos_bill_discount(
            bill=self.bill,
            user=self.owner,
            discount_type='percent',
            value=Decimal('5'),
            reason='Staff courtesy',
        )
        pre_total = self._expected_pre_discount_total()
        expected_discount = (pre_total * Decimal('0.05')).quantize(Decimal('0.01'))
        self.assertEqual(bill.discount_amount, expected_discount)
        self.assertEqual(bill.total, pre_total - expected_discount)

    def test_large_discount_requires_valid_pin(self):
        apply_pos_bill_discount(
            bill=self.bill,
            user=self.owner,
            discount_type='percent',
            value=Decimal('15'),
            reason='Manager special',
            manager_pin='4321',
        )
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.discount_type, 'percent')

    def test_large_discount_rejects_wrong_pin(self):
        original_total = self.bill.total
        with self.assertRaises(PermissionError):
            apply_pos_bill_discount(
                bill=self.bill,
                user=self.owner,
                discount_type='percent',
                value=Decimal('15'),
                reason='Manager special',
                manager_pin='9999',
            )
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total, original_total)
        self.assertEqual(self.bill.discount_amount, Decimal('0'))

    def test_discount_cannot_exceed_bill_total(self):
        with self.assertRaisesMessage(ValueError, 'cannot exceed'):
            apply_pos_bill_discount(
                bill=self.bill,
                user=self.owner,
                discount_type='flat',
                value=Decimal('99999'),
                reason='Too much',
                manager_pin='4321',
            )

    def test_discount_replaces_previous_value(self):
        apply_pos_bill_discount(
            bill=self.bill,
            user=self.owner,
            discount_type='percent',
            value=Decimal('5'),
            reason='First',
        )
        bill = apply_pos_bill_discount(
            bill=self.bill,
            user=self.owner,
            discount_type='flat',
            value=Decimal('50'),
            reason='Second',
        )
        self.assertEqual(bill.discount_amount, Decimal('50.00'))
        self.assertEqual(bill.discount_type, 'flat')
        self.assertEqual(bill.discount_reason, 'Second')

    def test_discount_endpoint_returns_updated_bill(self):
        response = self.client.post(
            f'/api/orders/pos/{self.order.id}/discount/',
            {
                'type': 'percent',
                'value': '5',
                'reason': 'Happy hour',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['discount_reason'], 'Happy hour')

    def test_discount_endpoint_rejects_bad_pin(self):
        response = self.client.post(
            f'/api/orders/pos/{self.order.id}/discount/',
            {
                'type': 'percent',
                'value': '15',
                'reason': 'Needs approval',
                'manager_pin': '0000',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 403)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.discount_amount, Decimal('0'))

    def test_cannot_discount_paid_bill(self):
        self.bill.status = Bill.Status.PAID
        self.bill.save(update_fields=['status'])
        response = self.client.post(
            f'/api/orders/pos/{self.order.id}/discount/',
            {'type': 'percent', 'value': '5', 'reason': 'Late'},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
