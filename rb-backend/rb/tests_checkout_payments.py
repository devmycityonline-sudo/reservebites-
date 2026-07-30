import hashlib
import hmac
import json
import uuid
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CustomerAddress, Notification, Restaurant
from rb.order_models import Cart, CartItem, CustomerCheckoutPaymentSession, Order
from rb.tax_models import TaxCategory, TaxCategoryVersion

User = get_user_model()

RAZORPAY_ENV = {
    'RAZORPAY_KEY_ID': 'rzp_test_key',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
    'RAZORPAY_WEBHOOK_SECRET': 'whsec_checkout_test',
}


def _payment_signature(order_id: str, payment_id: str, secret: str) -> str:
    body = f'{order_id}|{payment_id}'
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


def _webhook_signature(body: bytes, secret: str) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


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
            phone='9876543210',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Checkout Kitchen',
            slug='checkout-kitchen',
            city='Mumbai',
            state='Maharashtra',
            is_active=True,
            approval_status='approved',
            gst_number='27AAAAA0000A1Z5',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='checkout-main',
            city='Mumbai',
            state='Maharashtra',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        food_tax = TaxCategory.objects.create(
            name=f'Checkout Food {uuid.uuid4().hex[:8]}',
            hsn_sac_code='996331',
            applies_to=TaxCategory.AppliesTo.FOOD,
            is_active=True,
        )
        delivery_tax = TaxCategory.objects.create(
            name=f'Checkout Delivery {uuid.uuid4().hex[:8]}',
            hsn_sac_code='996511',
            applies_to=TaxCategory.AppliesTo.DELIVERY,
            is_active=True,
            is_system=True,
        )
        for cat, cgst, sgst, igst in (
            (food_tax, '2.50', '2.50', '5.00'),
            (delivery_tax, '9.00', '9.00', '18.00'),
        ):
            TaxCategoryVersion.objects.create(
                tax_category=cat,
                cgst_percent=Decimal(cgst),
                sgst_percent=Decimal(sgst),
                igst_percent=Decimal(igst),
                cess_percent=Decimal('0'),
                effective_from=timezone.now() - timedelta(days=1),
            )
        self.menu_item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Paneer Wrap',
            base_price=Decimal('200.00'),
            tax_category=food_tax,
            tax_category_locked=True,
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
        self.status_url = '/api/checkout/payments/{session_id}/status/'
        self.webhook_url = '/api/kiosk/payments/razorpay/webhook/'
        self.idempotency_key = 'delivery-dine-in-test-key'

    def test_direct_place_blocks_online_payment_method(self):
        response = self.client.post(self.place_url, {
            'idempotency_key': self.idempotency_key,
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Online payments must use the checkout payment flow', str(response.data))

    def test_takeaway_direct_place_blocks_upi(self):
        self.branch.accepts_takeaway = True
        self.branch.save(update_fields=['accepts_takeaway'])
        from rb.order_models import TakeawaySettings
        TakeawaySettings.objects.get_or_create(branch=self.branch, defaults={'is_enabled': True})
        response = self.client.post('/api/orders/takeaway/', {
            'branch_id': self.branch.id,
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
            'idempotency_key': 'tkw-block-upi',
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Online payments must use the checkout payment flow', str(response.data))

    def test_cod_place_still_works(self):
        response = self.client.post(self.place_url, {
            'idempotency_key': self.idempotency_key,
            'service_type': 'delivery',
            'payment_method': 'cod',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['order_number'])
        self.assertEqual(order.payment_method, 'cod')
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertEqual(order.idempotency_key, self.idempotency_key)
        self.assertTrue(
            Notification.objects.filter(user=self.owner, message__icontains=order.order_number).exists()
        )

    def test_cod_duplicate_idempotency_key_returns_same_order(self):
        payload = {
            'idempotency_key': 'cod-dup-key-001',
            'service_type': 'delivery',
            'payment_method': 'cod',
            'delivery_address_id': self.address.id,
        }
        first = self.client.post(self.place_url, payload, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        # Rebuild cart for second attempt (first order clears cart items/branch).
        cart = Cart.objects.get(user=self.customer)
        cart.branch = self.branch
        cart.service_type = 'delivery'
        cart.save(update_fields=['branch', 'service_type', 'updated_at'])
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
        second = self.client.post(self.place_url, payload, format='json')
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data['order_number'], second.data['order_number'])
        self.assertEqual(
            Order.objects.filter(user=self.customer, idempotency_key='cod-dup-key-001').count(),
            1,
        )

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_test123')
    def test_initiate_creates_pending_session(self, _mock_create_order):
        response = self.client.post(self.initiate_url, {
            'idempotency_key': 'upi-initiate-key-001',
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
    def test_initiate_rejects_duplicate_idempotency_after_order_placed(self, _mock_create_order):
        self.client.post(self.place_url, {
            'idempotency_key': 'upi-dup-after-cod',
            'service_type': 'delivery',
            'payment_method': 'cod',
            'delivery_address_id': self.address.id,
        }, format='json')
        cart = Cart.objects.get(user=self.customer)
        cart.branch = self.branch
        cart.service_type = 'delivery'
        cart.save(update_fields=['branch', 'service_type', 'updated_at'])
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
        response = self.client.post(self.initiate_url, {
            'idempotency_key': 'upi-dup-after-cod',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('idempotency_key', response.data)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_test123')
    def test_verify_rejects_bad_signature(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'upi-verify-bad-sig',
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
            'idempotency_key': 'upi-verify-success',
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

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_delivery_webhook')
    def test_webhook_places_delivery_order_from_checkout_session(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-webhook-key',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        session_id = initiate.data['session_id']

        body = json.dumps({
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_delivery_webhook',
                        'order_id': 'order_delivery_webhook',
                    }
                }
            },
        }).encode()
        signature = _webhook_signature(body, RAZORPAY_ENV['RAZORPAY_WEBHOOK_SECRET'])
        webhook_client = APIClient()
        response = webhook_client.post(
            self.webhook_url,
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['handled'])

        session = CustomerCheckoutPaymentSession.objects.get(id=session_id)
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PAID)
        self.assertIsNotNone(session.order_id)
        order = Order.objects.get(pk=session.order_id)
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)
        self.assertEqual(order.idempotency_key, 'delivery-webhook-key')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_verify_then_webhook')
    def test_webhook_does_not_duplicate_order_after_verify(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-verify-webhook-dup',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        payment_id = 'pay_verify_first'
        signature = _payment_signature(
            'order_verify_then_webhook',
            payment_id,
            RAZORPAY_ENV['RAZORPAY_KEY_SECRET'],
        )
        verify = self.client.post(self.verify_url, {
            'session_id': initiate.data['session_id'],
            'razorpay_order_id': 'order_verify_then_webhook',
            'razorpay_payment_id': payment_id,
            'razorpay_signature': signature,
        }, format='json')
        self.assertEqual(verify.status_code, status.HTTP_201_CREATED)
        order_count = Order.objects.filter(user=self.customer).count()

        body = json.dumps({
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': payment_id,
                        'order_id': 'order_verify_then_webhook',
                    }
                }
            },
        }).encode()
        webhook_client = APIClient()
        response = webhook_client.post(
            self.webhook_url,
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=_webhook_signature(body, RAZORPAY_ENV['RAZORPAY_WEBHOOK_SECRET']),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['handled'])
        self.assertEqual(Order.objects.filter(user=self.customer).count(), order_count)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_webhook_twice')
    def test_webhook_duplicate_delivery_is_idempotent(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-webhook-twice',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        body = json.dumps({
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_webhook_twice',
                        'order_id': 'order_webhook_twice',
                    }
                }
            },
        }).encode()
        signature = _webhook_signature(body, RAZORPAY_ENV['RAZORPAY_WEBHOOK_SECRET'])
        webhook_client = APIClient()
        first = webhook_client.post(
            self.webhook_url,
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        second = webhook_client.post(
            self.webhook_url,
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        self.assertTrue(first.data['data']['handled'])
        self.assertTrue(second.data['data']['handled'])
        self.assertEqual(
            Order.objects.filter(user=self.customer, idempotency_key='delivery-webhook-twice').count(),
            1,
        )

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_status_recovery')
    def test_status_endpoint_does_not_fulfill_paid_delivery_without_order(self, _mock_create_order):
        """Status GET reports state only; PAID-without-order fulfillment is reconcile-only."""
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-status-recovery',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        session.status = CustomerCheckoutPaymentSession.Status.PAID
        session.razorpay_payment_id = 'pay_status_recovery'
        session.save(update_fields=['status', 'razorpay_payment_id'])

        response = self.client.get(self.status_url.format(session_id=session.id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], CustomerCheckoutPaymentSession.Status.PAID)
        self.assertFalse(response.data['paid'])
        self.assertIsNone(response.data['order'])
        session.refresh_from_db()
        self.assertIsNone(session.order_id)

        reconcile = self.client.post('/api/checkout/payments/reconcile/', {
            'session_id': str(session.id),
        }, format='json')
        self.assertEqual(reconcile.status_code, status.HTTP_200_OK)
        self.assertEqual(reconcile.data['count'], 1)
        self.assertIsNotNone(reconcile.data['reconciled'][0]['order'])
        session.refresh_from_db()
        self.assertIsNotNone(session.order_id)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_reconcile_api')
    def test_reconcile_endpoint_fulfills_paid_session_without_order(self, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-reconcile-api',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        session.status = CustomerCheckoutPaymentSession.Status.PAID
        session.razorpay_payment_id = 'pay_reconcile_api'
        session.save(update_fields=['status', 'razorpay_payment_id'])

        response = self.client.post('/api/checkout/payments/reconcile/', {
            'session_id': str(session.id),
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(response.data['reconciled'][0]['order']['order_number'][:2], 'RB')
        session.refresh_from_db()
        self.assertIsNotNone(session.order_id)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_reconcile_service')
    @patch('rb.checkout_reconciliation.sync_checkout_payment_session_status')
    def test_reconcile_service_syncs_pending_then_places_order(self, mock_sync, _mock_create_order):
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'reconcile-service-key',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        paid_session = CustomerCheckoutPaymentSession.objects.get(pk=session.pk)
        paid_session.status = CustomerCheckoutPaymentSession.Status.PAID
        paid_session.razorpay_payment_id = 'pay_reconcile_service'
        paid_session.save(update_fields=['status', 'razorpay_payment_id'])
        mock_sync.return_value = (paid_session, 'pay_reconcile_service')

        from rb.checkout_reconciliation import reconcile_checkout_session
        from rb.checkout_payment_handlers import build_checkout_request_for_user

        updated = reconcile_checkout_session(session, request=build_checkout_request_for_user(self.customer))
        self.assertIsNotNone(updated)
        self.assertIsNotNone(updated.order_id)
        order = Order.objects.get(pk=updated.order_id)
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)

    def test_webhook_rejects_invalid_signature_when_secret_configured(self):
        body = json.dumps({
            'event': 'payment.captured',
            'payload': {'payment': {'entity': {'id': 'pay_x', 'order_id': 'order_x'}}},
        }).encode()
        with patch.dict('os.environ', RAZORPAY_ENV, clear=False):
            response = APIClient().post(
                self.webhook_url,
                data=body,
                content_type='application/json',
                HTTP_X_RAZORPAY_SIGNATURE='definitely-not-valid',
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data.get('success', True))

    def test_webhook_rejects_when_secret_unset_fail_closed(self):
        body = json.dumps({
            'event': 'payment.captured',
            'payload': {'payment': {'entity': {'id': 'pay_open', 'order_id': 'order_open'}}},
        }).encode()
        # Signature would be valid for a known secret — but secret must be blank.
        forged = _webhook_signature(body, 'whsec_should_not_matter')
        env = {
            'RAZORPAY_KEY_ID': 'rzp_test_key',
            'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
            'RAZORPAY_WEBHOOK_SECRET': '',
        }
        with patch.dict('os.environ', env, clear=False):
            response = APIClient().post(
                self.webhook_url,
                data=body,
                content_type='application/json',
                HTTP_X_RAZORPAY_SIGNATURE=forged,
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data.get('success', True))

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_reconcile_cmd')
    @patch('rb.checkout_reconciliation.sync_checkout_payment_session_status')
    def test_reconcile_command_syncs_pending_and_is_idempotent(self, mock_sync, _mock_create):
        """Razorpay captured + local PENDING → fulfill once; second run is a no-op."""
        initiate = self.client.post(self.initiate_url, {
            'idempotency_key': 'delivery-reconcile-cmd',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': self.address.id,
        }, format='json')
        self.assertEqual(
            initiate.status_code,
            status.HTTP_201_CREATED,
            getattr(initiate, 'data', initiate.content),
        )
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PENDING)
        CustomerCheckoutPaymentSession.objects.filter(pk=session.pk).update(
            created_at=timezone.now() - timedelta(minutes=10),
        )
        session.refresh_from_db()

        def _sync(sess):
            sess.status = CustomerCheckoutPaymentSession.Status.PAID
            sess.razorpay_payment_id = 'pay_reconcile_cmd'
            sess.save(update_fields=['status', 'razorpay_payment_id'])
            return sess, 'pay_reconcile_cmd'

        mock_sync.side_effect = _sync

        out1 = StringIO()
        call_command('reconcile_checkout_payments', '--min-age-seconds=60', stdout=out1)
        session.refresh_from_db()
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PAID)
        self.assertIsNotNone(session.order_id)
        order_id = session.order_id
        self.assertEqual(Order.objects.filter(user=self.customer).count(), 1)
        self.assertIn('Reconciled 1', out1.getvalue())

        out2 = StringIO()
        call_command('reconcile_checkout_payments', '--min-age-seconds=60', stdout=out2)
        self.assertEqual(Order.objects.filter(user=self.customer).count(), 1)
        session.refresh_from_db()
        self.assertEqual(session.order_id, order_id)
        self.assertIn('No stuck checkout sessions', out2.getvalue())
