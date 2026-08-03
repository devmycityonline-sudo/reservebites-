"""Extended payment regression tests — takeaway, drive-through, cross-cutting."""
import hashlib
import hmac
import uuid
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CustomerAddress, Notification, Restaurant
from rb.order_models import Cart, CartItem, CustomerCheckoutPaymentSession, DriveThroughSettings, Order, TakeawaySettings
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()

RAZORPAY_ENV = {
    'RAZORPAY_KEY_ID': 'rzp_test_key',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
}


def _payment_signature(order_id: str, payment_id: str, secret: str) -> str:
    body = f'{order_id}|{payment_id}'
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


class PaymentRegressionTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='reg_owner',
            email='reg_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='reg_customer',
            email='reg_customer@test.com',
            password='pass12345',
            role='customer',
            phone='9876543210',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Regression Kitchen',
            slug='regression-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='reg-main',
            is_active=True,
            is_primary=True,
            accepts_takeaway=True,
        )
        TakeawaySettings.objects.create(branch=self.branch, is_enabled=True)
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Burger',
            base_price=Decimal('100.00'),
            is_available=True,
            is_active=True,
        )
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.initiate_url = '/api/checkout/payments/initiate/'
        self.verify_url = '/api/checkout/payments/verify/'

    def _takeaway_payload(self, **extra):
        payload = {
            'branch_id': self.branch.id,
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
            'idempotency_key': str(uuid.uuid4()),
            'payment_method': 'cash',
        }
        payload.update(extra)
        return payload

    def _drive_payload(self, **extra):
        payload = {
            'branch_id': self.branch.id,
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
            'idempotency_key': str(uuid.uuid4()),
            'pickup_slot': 'asap',
            'pickup_minutes': 15,
            'vehicle_number': 'KA01AB1234',
            'payment_method': 'cash',
        }
        payload.update(extra)
        return payload

    def test_drive_through_direct_blocks_upi(self):
        response = self.client.post(
            '/api/orders/drive-through/',
            self._drive_payload(payment_method='upi'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Online payments must use the checkout payment flow', str(response.data))

    def test_drive_through_cash_order_succeeds(self):
        response = self.client.post(
            '/api/orders/drive-through/',
            self._drive_payload(payment_method='cash'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        payload = response.data.get('data', response.data)
        order = Order.objects.get(order_number=payload['order_number'])
        self.assertEqual(order.service_type, Order.ServiceType.DRIVE_THROUGH)
        self.assertEqual(order.payment_method, 'cash')
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertTrue(order.invoice_number)

    def test_takeaway_cash_still_works(self):
        response = self.client.post('/api/orders/takeaway/', self._takeaway_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        payload = response.data.get('data', response.data)
        order = Order.objects.get(order_number=payload['order_number'])
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertEqual(order.payment_method, 'cash')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_tkw')
    def test_takeaway_razorpay_verify_paid_single_notification(self, _mock):
        initiate = self.client.post(self.initiate_url, {
            **self._takeaway_payload(payment_method='upi'),
            'order_type': 'takeaway',
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        sig = _payment_signature('order_tkw', 'pay_tkw', RAZORPAY_ENV['RAZORPAY_KEY_SECRET'])
        verify = self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_tkw',
            'razorpay_payment_id': 'pay_tkw',
            'razorpay_signature': sig,
        }, format='json')
        self.assertEqual(verify.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=verify.data['order_number'])
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)
        notes = Notification.objects.filter(user=self.owner, message__icontains=order.order_number)
        self.assertEqual(notes.count(), 1)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_drv')
    def test_drive_through_razorpay_verify_paid(self, _mock):
        initiate = self.client.post(self.initiate_url, {
            **self._drive_payload(payment_method='upi'),
            'order_type': 'drive_through',
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        sig = _payment_signature('order_drv', 'pay_drv', RAZORPAY_ENV['RAZORPAY_KEY_SECRET'])
        verify = self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_drv',
            'razorpay_payment_id': 'pay_drv',
            'razorpay_signature': sig,
        }, format='json')
        self.assertEqual(verify.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=verify.data['order_number'])
        self.assertEqual(order.service_type, Order.ServiceType.DRIVE_THROUGH)
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_retry')
    def test_verify_idempotent_when_session_already_paid(self, _mock):
        address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='A',
            city='Mumbai',
            state='MH',
            pincode='400001',
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch)
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'regression-verify-idempotent-paid',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': address.id,
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        sig = _payment_signature('order_retry', 'pay_retry', RAZORPAY_ENV['RAZORPAY_KEY_SECRET'])
        payload = {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_retry',
            'razorpay_payment_id': 'pay_retry',
            'razorpay_signature': sig,
        }
        first = self.client.post(self.verify_url, payload, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        order_count = Order.objects.filter(user=self.customer).count()
        second = self.client.post(self.verify_url, payload, format='json')
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(Order.objects.filter(user=self.customer).count(), order_count)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_fail')
    def test_failed_verify_leaves_cart_intact(self, _mock):
        cart = Cart.objects.create(user=self.customer, branch=self.branch)
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=2)
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'regression-failed-verify-cart-intact',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': CustomerAddress.objects.create(
                user=self.customer,
                label='home',
                house_no='2',
                area='B',
                city='Mumbai',
                state='MH',
                pincode='400002',
            ).id,
        }, format='json')
        self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_fail',
            'razorpay_payment_id': 'pay_bad',
            'razorpay_signature': 'invalid',
        }, format='json')
        self.assertEqual(cart.items.count(), 1)
        self.assertEqual(cart.items.first().quantity, 2)
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.FAILED)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    def test_initiate_returns_503_without_razorpay_when_keys_cleared(self):
        with patch.dict('os.environ', {'RAZORPAY_KEY_ID': '', 'RAZORPAY_KEY_SECRET': ''}, clear=False):
            cart = Cart.objects.create(user=self.customer, branch=self.branch)
            CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
            response = self.client.post(self.initiate_url, {
                'service_type': 'delivery',
                'payment_method': 'upi',
                'delivery_address_id': CustomerAddress.objects.create(
                    user=self.customer,
                    label='home',
                    house_no='3',
                    area='C',
                    city='Mumbai',
                    state='MH',
                    pincode='400003',
                ).id,
            }, format='json')
            self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
