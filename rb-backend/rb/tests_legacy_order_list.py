"""Pagination + query behavior for legacy GET /api/orders/."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.order_models import Order, OrderItem

UserModel = get_user_model()


class LegacyOrderListPaginationTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='legacy-olist-owner',
            email='legacy-olist-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='legacy-olist-cust',
            email='legacy-olist-cust@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Legacy OList Rest',
            slug='legacy-olist-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='legacy-olist-main',
            is_active=True,
            is_primary=True,
        )
        for i in range(25):
            order = Order.objects.create(
                order_number=f'RBLEGACY{i:05d}',
                user=self.customer,
                restaurant=self.restaurant,
                branch=self.branch,
                service_type=Order.ServiceType.TAKEAWAY,
                status=Order.Status.COMPLETED,
                subtotal=Decimal('100.00'),
                tax_amount=Decimal('0.00'),
                discount_amount=Decimal('0.00'),
                total_amount=Decimal('100.00'),
                payment_method='cash',
                payment_status=Order.PaymentStatus.PAID,
                order_source=Order.OrderSource.APP,
                idempotency_key=f'legacy-olist-{i}',
            )
            OrderItem.objects.create(
                order=order,
                menu_item_name=f'Item {i}',
                quantity=1,
                unit_price=Decimal('100.00'),
                addons_total=Decimal('0.00'),
                item_total=Decimal('100.00'),
            )

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = '/api/orders/'

    def test_default_page_returns_twenty_of_twenty_five(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['count'], 25)
        self.assertEqual(data['page'], 1)
        self.assertEqual(data['page_size'], 20)
        self.assertEqual(data['total_pages'], 2)
        self.assertEqual(len(data['results']), 20)
        self.assertEqual(response['Deprecation'], 'true')
        self.assertIn('/api/orders/my/', response['Link'])

    def test_page_two_returns_remainder(self):
        response = self.client.get(self.url, {'page': 2, 'page_size': 20})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['count'], 25)
        self.assertEqual(data['page'], 2)
        self.assertEqual(len(data['results']), 5)

    def test_prefetch_avoids_n_plus_one_on_items(self):
        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get(self.url, {'page_size': 20})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']['results']), 20)
        order_item_selects = sum(
            1
            for q in ctx.captured_queries
            if 'from `order_items`' in q['sql'].lower()
            or 'from "order_items"' in q['sql'].lower()
            or 'from order_items' in q['sql'].lower()
        )
        status_log_selects = sum(
            1
            for q in ctx.captured_queries
            if 'order_status_log' in q['sql'].lower() and q['sql'].lstrip().upper().startswith('SELECT')
        )
        self.assertLessEqual(
            order_item_selects,
            2,
            f'Expected prefetched order items (≤2 SELECTs), got {order_item_selects}',
        )
        self.assertLessEqual(
            status_log_selects,
            2,
            f'Expected prefetched status logs (≤2 SELECTs), got {status_log_selects}',
        )
