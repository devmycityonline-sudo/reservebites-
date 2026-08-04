"""Public table QR order create — tax snapshots + invoice."""
import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from menu.models import MenuCategory
from rb.models import Branch, Restaurant, Table
from rb.order_models import Order, OrderItem
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PublicTableQrOrderCreateTests(APITestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='table-qr-create-owner',
            email='table-qr-create-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Table QR Cafe',
            slug='table-qr-cafe',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='tqr-main',
            is_active=True,
            is_primary=True,
            state='Maharashtra',
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T7',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Table Thali',
            base_price=Decimal('100.00'),
            is_available=True,
            is_active=True,
        )
        self.client = APIClient()
        self.url = f'/api/table/{self.table.qr_token}/order/'

    def test_table_qr_order_create_succeeds_with_invoice_and_tax_snapshots(self):
        response = self.client.post(
            self.url,
            {
                'guest_name': 'Walk-in Guest',
                'guest_phone': '9876543210',
                'idempotency_key': str(uuid.uuid4()),
                'payment_method': 'cash',
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        order_number = response.data['data']['order_number']
        order = Order.objects.get(order_number=order_number)
        self.assertEqual(order.service_type, Order.ServiceType.DINE_IN)
        self.assertTrue(order.invoice_number)
        self.assertTrue(order.invoice_financial_year)
        self.assertGreater(order.tax_amount, Decimal('0'))

        items = list(OrderItem.objects.filter(order=order))
        self.assertEqual(len(items), 1)
        item = items[0]
        self.assertTrue(item.tax_category_id or item.hsn_sac_code or item.tax_amount is not None)
        self.assertIsNotNone(item.taxable_value)
        self.assertGreaterEqual(item.tax_amount, Decimal('0'))
