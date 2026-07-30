import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.checkout_amount_guard import checkout_amounts_match
from rb.models import Branch, CustomerAddress, Restaurant
from rb.order_models import Cart, CartItem, CustomerCheckoutPaymentSession, Order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax
from rb.tests_checkout_payments import RAZORPAY_ENV, _payment_signature

User = get_user_model()


class CheckoutAmountGuardTests(APITestCase):
    def test_tolerance_allows_one_paisa_drift(self):
        self.assertTrue(checkout_amounts_match(Decimal('250.00'), Decimal('250.01')))

    def test_tolerance_rejects_larger_drift(self):
        self.assertFalse(checkout_amounts_match(Decimal('250.00'), Decimal('251.00')))


class PlaceOrderCust11Tests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='cust11_owner',
            email='cust11_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='cust11_customer',
            email='cust11_customer@test.com',
            password='pass12345',
            role='customer',
            phone='9876543210',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Cust11 Kitchen',
            slug='cust11-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
            minimum_order_amount=Decimal('500.00'),
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='cust11-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Cust11 Bowl',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Test',
            city='Mumbai',
            state='Maharashtra',
            pincode='400001',
            is_default=True,
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.place_url = '/api/orders/place/'

    def test_place_order_rejects_unavailable_cart_items(self):
        self.menu_item.is_available = False
        self.menu_item.save(update_fields=['is_available'])
        response = self.client.post(
            self.place_url,
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cod',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        body = response.data
        payload = body if isinstance(body, dict) and 'unavailable_items' in body else body.get('error', '')
        self.assertIn('unavailable_items', str(payload).lower() + str(body))
        self.assertFalse(Order.objects.filter(user=self.customer).exists())

    def test_place_order_rejects_below_minimum_order_amount(self):
        response = self.client.post(
            self.place_url,
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cod',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Minimum order', str(response.data))
        self.assertFalse(Order.objects.filter(user=self.customer).exists())

    def test_dine_in_also_rejects_unavailable_items(self):
        cart = Cart.objects.get(user=self.customer)
        cart.service_type = 'dine_in'
        cart.save(update_fields=['service_type', 'updated_at'])
        self.menu_item.is_available = False
        self.menu_item.save(update_fields=['is_available'])
        response = self.client.post(
            self.place_url,
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'dine_in',
                'payment_method': 'cod',
                'table_number': 'T5',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Order.objects.filter(user=self.customer).exists())


class CheckoutPriceDriftTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='drift_owner',
            email='drift_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='drift_customer',
            email='drift_customer@test.com',
            password='pass12345',
            role='customer',
            phone='9876543210',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Drift Kitchen',
            slug='drift-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='drift-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Drift Plate',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Test',
            city='Mumbai',
            state='Maharashtra',
            pincode='400001',
            is_default=True,
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_verify_rejects_when_cart_total_drifts_after_payment_initiated(self):
        from unittest.mock import patch

        with patch.dict('os.environ', RAZORPAY_ENV, clear=False):
            with patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_drift_test'):
                initiate = self.client.post(
                    '/api/checkout/payments/initiate/',
                    {
                        'idempotency_key': 'drift-verify-key',
                        'service_type': 'delivery',
                        'payment_method': 'upi',
                        'delivery_address_id': self.address.id,
                    },
                    format='json',
                )
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        session_id = initiate.data['session_id']

        self.menu_item.base_price = Decimal('350.00')
        self.menu_item.save(update_fields=['base_price'])

        payment_id = 'pay_drift_test'
        signature = _payment_signature('order_drift_test', payment_id, RAZORPAY_ENV['RAZORPAY_KEY_SECRET'])
        with patch.dict('os.environ', RAZORPAY_ENV, clear=False):
            verify = self.client.post(
                '/api/checkout/payments/verify/',
                {
                    'session_id': session_id,
                    'razorpay_order_id': 'order_drift_test',
                    'razorpay_payment_id': payment_id,
                    'razorpay_signature': signature,
                },
                format='json',
            )
        self.assertEqual(verify.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(verify.data.get('cart_total_changed'))
        self.assertFalse(Order.objects.filter(user=self.customer).exists())
        session = CustomerCheckoutPaymentSession.objects.get(id=session_id)
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.FAILED)
