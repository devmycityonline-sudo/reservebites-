import hashlib
import hmac
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CustomerAddress, Notification, Restaurant
from rb.order_models import Cart, CartItem, CustomerCheckoutPaymentSession, Order

User = get_user_model()

RAZORPAY_ENV = {
    'RAZORPAY_KEY_ID': 'rzp_test_key',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
}


def _payment_signature(order_id: str, payment_id: str, secret: str) -> str:
    body = f'{order_id}|{payment_id}'
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


class CheckoutPaymentTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='checkout_owner',
            email='checkout_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='checkout_customer',
            email='checkout_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Checkout Customer',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Checkout Kitchen',
            slug='checkout-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='checkout-main',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Paneer Wrap',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='12',
            area='Test Street',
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
        self.config_url = '/api/checkout/payments/config/'
        self.initiate_url = '/api/checkout/payments/initiate/'
        self.verify_url = '/api/checkout/payments/verify/'

    def test_direct_place_blocks_online_payment_method(self):
        response = self.client.post(self.place_url, {
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Online payments must use the checkout payment flow', str(response.data))

    def test_takeaway_direct_place_blocks_upi(self):
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        menu_item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Wrap',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )
        self.branch.accepts_takeaway = True
        self.branch.save(update_fields=['accepts_takeaway'])
        from rb.order_models import TakeawaySettings
        TakeawaySettings.objects.get_or_create(branch=self.branch, defaults={'is_enabled': True})
        response = self.client.post('/api/orders/takeaway/', {
            'branch_id': self.branch.id,
            'items': [{'menu_item_id': menu_item.id, 'quantity': 1, 'addon_ids': []}],
            'idempotency_key': 'tkw-block-upi',
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Online payments must use the checkout payment flow', str(response.data))

    def test_cod_place_still_works(self):
        response = self.client.post(self.place_url, {
            'service_type': 'delivery',
            'payment_method': 'cod',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['order_number'])
        self.assertEqual(order.payment_method, 'cod')
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertTrue(
            Notification.objects.filter(user=self.owner, message__icontains=order.order_number).exists()
        )

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_test123')
    def test_initiate_creates_pending_session(self, _mock_create_order):
        response = self.client.post(self.initiate_url, {
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['razorpay_order_id'], 'order_test123')
        session = CustomerCheckoutPaymentSession.objects.get(id=response.data['session_id'])
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PENDING)
        self.assertFalse(Order.objects.filter(user=self.customer).exists())

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_test123')
    def test_verify_rejects_bad_signature(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        response = self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_test123',
            'razorpay_payment_id': 'pay_bad',
            'razorpay_signature': 'invalid',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Order.objects.filter(user=self.customer).exists())
        self.assertFalse(Notification.objects.filter(user=self.owner).exists())

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_test123')
    def test_verify_success_places_paid_order_and_notifies(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'service_type': 'dine_in',
            'payment_method': 'upi',
            'table_number': 'T1',
            'number_of_guests': 2,
        }, format='json')
        payment_id = 'pay_test456'
        signature = _payment_signature('order_test123', payment_id, RAZORPAY_ENV['RAZORPAY_KEY_SECRET'])
        response = self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_test123',
            'razorpay_payment_id': payment_id,
            'razorpay_signature': signature,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['order_number'])
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)
        self.assertEqual(order.payment_method, 'upi')
        self.assertTrue(
            Notification.objects.filter(user=self.owner, message__icontains=order.order_number).exists()
        )
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PAID)
        self.assertEqual(session.order_id, order.id)

    @patch.dict('os.environ', {'RAZORPAY_KEY_ID': '', 'RAZORPAY_KEY_SECRET': ''}, clear=False)
    def test_config_reports_disabled_without_keys(self):
        response = self.client.get(self.config_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['razorpay_enabled'])

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    def test_config_reports_enabled_with_keys(self):
        response = self.client.get(self.config_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['razorpay_enabled'])
        self.assertEqual(response.data['razorpay_key_id'], 'rzp_test_key')
