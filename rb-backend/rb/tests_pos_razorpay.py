"""Automated tests for POS Razorpay payment link + polling flow."""
import uuid
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.bill_services import generate_order_bill
from rb.checkout_payment_constants import CheckoutOrderType
from rb.models import Branch, Restaurant
from rb.order_models import Bill, BillPayment, CustomerCheckoutPaymentSession, Order
from rb.pos_services import build_pos_line_items, create_pos_order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()

RAZORPAY_ENV = {
    'RAZORPAY_KEY_ID': 'rzp_test_key',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
}

MOCK_PAYMENT_LINK = {
    'payment_link_id': 'plink_pos_test',
    'short_url': 'https://rzp.io/i/pos-test',
    'order_id': 'order_pos_rzp_123',
}

MOCK_PAYMENT_LINK_NO_ORDER = {
    'payment_link_id': 'plink_pos_no_order',
    'short_url': 'https://rzp.io/i/pos-no-order',
    'order_id': '',
}


def _mark_session_paid(session, payment_id='pay_pos_test_1'):
    session.status = CustomerCheckoutPaymentSession.Status.PAID
    session.razorpay_payment_id = payment_id
    session.paid_at = timezone.now()
    session.save(update_fields=['status', 'razorpay_payment_id', 'paid_at'])
    return session, payment_id


def _sync_paid(session, payment_id='pay_pos_test_1'):
    return _mark_session_paid(session, payment_id)


def _sync_pending(session):
    return session, None


def _patch_sync_paid(func):
    """Patch Razorpay poll used by finalize_pos_session_if_paid and non-POS status sync."""
    return patch(
        'rb.kiosk_razorpay.sync_checkout_payment_session_status',
        side_effect=_sync_paid,
    )(func)


def _patch_sync_pending(func):
    return patch(
        'rb.kiosk_razorpay.sync_checkout_payment_session_status',
        side_effect=_sync_pending,
    )(func)


def _patch_sync_raises(func):
    def _sync_error(session):
        raise ConnectionError('Razorpay unreachable')

    return patch(
        'rb.kiosk_razorpay.sync_checkout_payment_session_status',
        side_effect=_sync_error,
    )(func)


class PosRazorpayPaymentTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='pos_pay_owner',
            email='pos_pay_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='POS Pay Kitchen',
            slug='pos-pay-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='pos-pay-main',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='POS Burger',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        self.pos_order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
        )
        self.bill, _ = generate_order_bill(self.pos_order)

        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        self.initiate_url = '/api/checkout/payments/initiate/'
        self.verify_url = '/api/checkout/payments/verify/'

    def _status_url(self, session_id):
        return f'/api/checkout/payments/{session_id}/status/'

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    def test_pos_initiate_creates_pending_session(self, _mock_link):
        response = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['order_type'], CheckoutOrderType.POS)
        self.assertEqual(response.data['razorpay_order_id'], MOCK_PAYMENT_LINK['order_id'])
        self.assertEqual(response.data['payment_link_url'], MOCK_PAYMENT_LINK['short_url'])

        session = CustomerCheckoutPaymentSession.objects.get(id=response.data['session_id'])
        self.assertEqual(session.order_type, CheckoutOrderType.POS)
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PENDING)
        self.assertEqual(session.razorpay_order_id, MOCK_PAYMENT_LINK['order_id'])
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.UNPAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 0)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK_NO_ORDER)
    def test_pos_initiate_succeeds_when_razorpay_omits_order_id(self, _mock_link):
        """Razorpay payment-link create often returns no order_id until the customer pays."""
        response = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['payment_link_url'], MOCK_PAYMENT_LINK_NO_ORDER['short_url'])
        self.assertEqual(response.data['razorpay_order_id'], '')

        session = CustomerCheckoutPaymentSession.objects.get(id=response.data['session_id'])
        self.assertEqual(session.checkout_payload.get('payment_link_id'), 'plink_pos_no_order')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    @_patch_sync_paid
    def test_status_poll_records_bill_payment_once(self, _mock_sync, _mock_link):
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        session_id = initiate.data['session_id']

        first = self.client.get(self._status_url(session_id))
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertTrue(first.data['paid'])

        second = self.client.get(self._status_url(session_id))
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertTrue(second.data['paid'])

        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.PAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 1)
        session = CustomerCheckoutPaymentSession.objects.get(id=session_id)
        self.assertEqual(session.status, CustomerCheckoutPaymentSession.Status.PAID)
        self.assertEqual(session.order_id, self.pos_order.id)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    @_patch_sync_pending
    def test_status_poll_pending_leaves_bill_unpaid(self, _mock_sync, _mock_link):
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])

        response = self.client.get(self._status_url(session.id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['paid'])
        self.assertEqual(response.data['status'], CustomerCheckoutPaymentSession.Status.PENDING)

        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.UNPAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 0)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    def test_expired_pos_session_not_marked_paid(self, _mock_link):
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        CustomerCheckoutPaymentSession.objects.filter(pk=session.pk).update(
            expires_at=timezone.now() - timezone.timedelta(minutes=1),
        )

        response = self.client.get(self._status_url(session.id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['paid'])
        self.assertEqual(response.data['status'], CustomerCheckoutPaymentSession.Status.EXPIRED)

        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.UNPAID)

    def test_manual_cash_bill_payment_still_works(self):
        response = self.client.post(
            f'/api/bills/{self.bill.id}/payments/',
            {'amount': str(self.bill.total), 'method': 'cash'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.PAID)
        payment = BillPayment.objects.get(bill=self.bill)
        self.assertEqual(payment.method, 'cash')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    def test_pos_verify_uses_poll_not_checkout_signature(self, _mock_link):
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        session_id = initiate.data['session_id']

        pending_verify = self.client.post(self.verify_url, {
            'session_id': session_id,
            'razorpay_order_id': 'wrong',
            'razorpay_payment_id': 'wrong',
            'razorpay_signature': 'wrong',
        }, format='json')
        self.assertEqual(pending_verify.status_code, status.HTTP_402_PAYMENT_REQUIRED)

        with patch(
            'rb.kiosk_razorpay.sync_checkout_payment_session_status',
            side_effect=_sync_paid,
        ):
            paid_verify = self.client.post(self.verify_url, {'session_id': session_id}, format='json')
        self.assertEqual(paid_verify.status_code, status.HTTP_200_OK)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.PAID)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    @patch('rb.checkout_payment_views.create_razorpay_order', return_value='order_delivery_only')
    def test_pos_and_delivery_sessions_are_isolated(self, _mock_order, _mock_link):
        from rb.models import CustomerAddress

        customer = User.objects.create_user(
            username='pos_iso_customer',
            email='pos_iso_customer@test.com',
            password='pass12345',
            role='customer',
        )
        address = CustomerAddress.objects.create(
            user=customer,
            label='home',
            house_no='9',
            area='Block',
            city='Mumbai',
            state='MH',
            pincode='400001',
        )
        from rb.order_models import Cart, CartItem

        cart = Cart.objects.create(user=customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        customer_client = APIClient()
        customer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(customer).access_token}')
        delivery_initiate = customer_client.post(self.initiate_url, {
            'idempotency_key': 'pos-razorpay-delivery-session-isolated',
            'service_type': 'delivery',
            'payment_method': 'upi',
            'delivery_address_id': address.id,
        }, format='json')
        self.assertEqual(delivery_initiate.status_code, status.HTTP_201_CREATED)
        delivery_session = CustomerCheckoutPaymentSession.objects.get(id=delivery_initiate.data['session_id'])
        self.assertEqual(delivery_session.order_type, CheckoutOrderType.DELIVERY_DINE_IN)

        pos_initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        pos_session = CustomerCheckoutPaymentSession.objects.get(id=pos_initiate.data['session_id'])
        self.assertEqual(pos_session.order_type, CheckoutOrderType.POS)

        pos_verify_pending = self.client.post(self.verify_url, {'session_id': pos_session.id}, format='json')
        self.assertEqual(pos_verify_pending.status_code, status.HTTP_402_PAYMENT_REQUIRED)

        delivery_verify_pending = customer_client.post(self.verify_url, {
            'session_id': delivery_session.id,
        }, format='json')
        self.assertEqual(delivery_verify_pending.status_code, status.HTTP_400_BAD_REQUEST)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    @_patch_sync_paid
    def test_partial_razorpay_then_cash_completes_bill(self, _mock_sync, _mock_link):
        partial = (self.bill.total / Decimal('2')).quantize(Decimal('0.01'))
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
            'amount': str(partial),
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)

        poll = self.client.get(self._status_url(initiate.data['session_id']))
        self.assertEqual(poll.status_code, status.HTTP_200_OK)
        self.assertTrue(poll.data['paid'])

        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.UNPAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 1)
        upi_payment = BillPayment.objects.get(bill=self.bill)
        self.assertEqual(upi_payment.method, 'upi')
        self.assertEqual(upi_payment.amount, partial)

        remainder = self.bill.total - partial
        cash = self.client.post(
            f'/api/bills/{self.bill.id}/payments/',
            {'amount': str(remainder), 'method': 'cash'},
            format='json',
        )
        self.assertEqual(cash.status_code, status.HTTP_201_CREATED)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.PAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 2)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    @_patch_sync_raises
    def test_status_poll_network_error_leaves_bill_unpaid(self, _mock_sync, _mock_link):
        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        session_id = initiate.data['session_id']

        response = self.client.get(self._status_url(session_id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['paid'])
        self.assertEqual(response.data['status'], CustomerCheckoutPaymentSession.Status.PENDING)

        self.bill.refresh_from_db()
        self.assertEqual(self.bill.status, Bill.Status.UNPAID)
        self.assertEqual(BillPayment.objects.filter(bill=self.bill).count(), 0)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK_NO_ORDER)
    def test_webhook_matches_pos_session_via_notes_when_order_id_empty_at_create(self, _mock_link):
        """Payment-link create often omits order_id; webhook must still find the session."""
        from rb.kiosk_razorpay import handle_razorpay_webhook_event

        initiate = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': self.bill.id,
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        session = CustomerCheckoutPaymentSession.objects.get(id=initiate.data['session_id'])
        self.assertEqual(session.razorpay_order_id, '')

        event = {
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_pos_notes_1',
                        'order_id': 'order_assigned_after_pay',
                        'notes': {'checkout_reference': session.reference},
                    },
                },
            },
        }
        with patch(
            'rb.checkout_payment_handlers.fulfill_customer_checkout_payment_session',
            return_value=(True, session),
        ) as fulfill:
            handled = handle_razorpay_webhook_event(event)
        self.assertTrue(handled)
        fulfill.assert_called_once()
        session.refresh_from_db()
        self.assertEqual(session.razorpay_order_id, 'order_assigned_after_pay')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.checkout_payment_views.create_razorpay_payment_link', return_value=MOCK_PAYMENT_LINK)
    def test_split_bill_voids_main_bill_for_razorpay(self, _mock_link):
        from rb.split_bill_services import create_split_bills

        dine_line = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 2, 'addon_ids': []}],
        )
        dine_order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=dine_line,
            idempotency_key=str(uuid.uuid4()),
            table_number='T-1',
        )
        dine_bill, _ = generate_order_bill(dine_order)
        items = list(dine_order.items.filter(item_status='active'))
        create_split_bills(
            order=dine_order,
            splits=[
                {'label': 'Guest A', 'items': [{'order_item_id': items[0].id, 'quantity': 1}]},
                {'label': 'Guest B', 'items': [{'order_item_id': items[0].id, 'quantity': 1}]},
            ],
        )
        dine_bill.refresh_from_db()
        self.assertEqual(dine_bill.status, Bill.Status.VOIDED)

        response = self.client.post(self.initiate_url, {
            'order_type': CheckoutOrderType.POS,
            'bill_id': dine_bill.id,
            'payment_method': 'upi',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
