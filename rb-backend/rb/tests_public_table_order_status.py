"""Public table QR order status — binding + session boundary checks."""
import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from rb.models import Branch, Restaurant, Table
from rb.order_models import Order
from rb.table_order_services import get_or_create_table_guest_user

User = get_user_model()


class PublicTableOrderStatusTests(APITestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='table-track-owner',
            email='table-track-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Table Track Cafe',
            slug='table-track-cafe',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='tt-main',
            is_active=True,
            is_primary=True,
        )
        self.table_a = Table.objects.create(
            branch=self.branch,
            table_number='A1',
            capacity=4,
            status=Table.Status.OCCUPIED,
        )
        self.table_b = Table.objects.create(
            branch=self.branch,
            table_number='B2',
            capacity=4,
            status=Table.Status.OCCUPIED,
        )
        self.guest = get_or_create_table_guest_user(self.branch)
        self.client = APIClient()

    def _create_dine_in(self, *, table: Table, order_number: str, order_status=Order.Status.PREPARING):
        return Order.objects.create(
            order_number=order_number,
            user=self.guest,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            status=order_status,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('5.00'),
            total_amount=Decimal('105.00'),
            table_number=str(table.table_number),
        )

    def test_qr_token_is_random_uuid(self):
        self.assertIsInstance(self.table_a.qr_token, uuid.UUID)
        self.assertNotEqual(self.table_a.qr_token, self.table_b.qr_token)
        # Not derived from table number / PK.
        self.assertNotEqual(str(self.table_a.qr_token), self.table_a.table_number)
        self.assertNotEqual(str(self.table_a.qr_token), str(self.table_a.pk))

    def test_valid_token_and_own_order_succeeds(self):
        order = self._create_dine_in(table=self.table_a, order_number='RBTBLA001')
        response = self.client.get(
            f'/api/table/{self.table_a.qr_token}/orders/{order.order_number}/',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['order_number'], order.order_number)
        self.assertEqual(data['service_type'], 'dine_in')
        self.assertIn('status', data)
        self.assertIn('items', data)
        # Same public track serializer — no PII fields.
        self.assertNotIn('customer_name', data)
        self.assertNotIn('email', data)

    def test_token_a_cannot_read_table_b_order(self):
        order_b = self._create_dine_in(table=self.table_b, order_number='RBTBLB001')
        response = self.client.get(
            f'/api/table/{self.table_a.qr_token}/orders/{order_b.order_number}/',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotIn('items', response.data.get('data') or {})

    def test_token_rejects_non_dine_in_order_number(self):
        delivery = Order.objects.create(
            order_number='RBDELX001',
            user=self.guest,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.PREPARING,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('5.00'),
            total_amount=Decimal('105.00'),
        )
        response = self.client.get(
            f'/api/table/{self.table_a.qr_token}/orders/{delivery.order_number}/',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_completed_past_session_order_not_readable(self):
        """Static QR must not keep serving historical/completed orders for this table."""
        order = self._create_dine_in(
            table=self.table_a,
            order_number='RBTBLDONE1',
            order_status=Order.Status.COMPLETED,
        )
        response = self.client.get(
            f'/api/table/{self.table_a.qr_token}/orders/{order.order_number}/',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cancelled_order_not_readable(self):
        order = self._create_dine_in(
            table=self.table_a,
            order_number='RBTBLCANC1',
            order_status=Order.Status.CANCELLED,
        )
        response = self.client.get(
            f'/api/table/{self.table_a.qr_token}/orders/{order.order_number}/',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_unknown_token_returns_404_without_leakage(self):
        order = self._create_dine_in(table=self.table_a, order_number='RBTBLA002')
        fake = uuid.uuid4()
        response = self.client.get(f'/api/table/{fake}/orders/{order.order_number}/')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.data.get('message'), 'Table not found.')
        self.assertNotIn('items', response.data.get('data') or {})

    def test_malformed_token_rejected_by_router(self):
        response = self.client.get('/api/table/not-a-uuid/orders/RBTBLA003/')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
