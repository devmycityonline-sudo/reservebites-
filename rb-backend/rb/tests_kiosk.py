import hashlib
import hmac
import json
import uuid
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import generate_qr_secret, issue_kiosk_token
from rb.models import Branch, Kiosk, KioskPaymentSession, Restaurant, User
from rb.order_models import Order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()

RAZORPAY_ENV = {
    'RAZORPAY_KEY_ID': 'rzp_test_key',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret',
    'RAZORPAY_WEBHOOK_SECRET': 'whsec_kiosk_test',
}


def _payment_signature(order_id: str, payment_id: str, secret: str) -> str:
    body = f'{order_id}|{payment_id}'
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


def _webhook_signature(body: bytes, secret: str) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


class KioskPhase2Mixin:
    def _create_menu_item(self, branch, name='Kiosk Burger', price='150.00'):
        category = MenuCategory.objects.create(branch=branch, name='Mains', is_active=True)
        return create_menu_item_with_tax(
            category=category,
            branch=branch,
            name=name,
            base_price=Decimal(price),
            is_available=True,
            is_active=True,
        )

    def _kiosk_client(self, kiosk):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(kiosk)}')
        return client

    def _order_payload(self, menu_item, **overrides):
        payload = {
            'service_type': 'takeaway',
            'items': [{'menu_item_id': menu_item.id, 'quantity': 1}],
            'payment_method': 'cash',
            'idempotency_key': str(uuid.uuid4()),
        }
        payload.update(overrides)
        return payload


class KioskManagementTests(KioskPhase2Mixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kiosk-owner',
            email='kiosk-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Kiosk Owner',
        )
        self.other_owner = UserModel.objects.create_user(
            username='other-kiosk-owner',
            email='other-kiosk-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Kiosk Test Place',
            slug='kiosk-test-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kiosk-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
            accepts_takeaway=True,
        )
        # SaaS create-kiosk enforcement (check_can_add_active_kiosk) needs an entitled
        # branch — AddonModule + active BranchAddonSubscription quantity.
        from decimal import Decimal

        from rb.saas_billing_models import AddonModule, BranchAddonSubscription

        kiosk_addon, _ = AddonModule.objects.get_or_create(
            code='kiosk',
            defaults={
                'name': 'Kiosk',
                'billing_unit': AddonModule.BillingUnit.PER_DEVICE,
                'price_monthly': Decimal('500.00'),
                'price_annual': Decimal('5000.00'),
                'is_active': True,
            },
        )
        if not kiosk_addon.is_active:
            kiosk_addon.is_active = True
            kiosk_addon.save(update_fields=['is_active'])
        BranchAddonSubscription.objects.update_or_create(
            branch=self.branch,
            addon=kiosk_addon,
            defaults={'quantity': 2, 'is_active': True},
        )
        owner_token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kiosks/'
        )

    def test_owner_creates_kiosk(self):
        response = self.client.post(self.base_url, {'name': 'Entrance Kiosk'}, format='json')
        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            getattr(response, 'data', response.content),
        )
        self.assertTrue(response.data['success'])
        data = response.data['data']
        self.assertEqual(data['name'], 'Entrance Kiosk')
        self.assertEqual(len(data['pin']), 6)
        self.assertTrue(data['qr_payload']['qr_secret'])
        self.assertTrue(Kiosk.objects.filter(branch=self.branch, name='Entrance Kiosk').exists())

    def test_owner_create_blocked_without_kiosk_entitlement(self):
        """Entitlement gate remains enforced when capacity is exhausted (0/0)."""
        from rb.saas_billing_models import AddonModule, BranchAddonSubscription

        addon = AddonModule.objects.get(code='kiosk')
        BranchAddonSubscription.objects.filter(branch=self.branch, addon=addon).update(
            quantity=0,
            is_active=True,
        )
        response = self.client.post(self.base_url, {'name': 'Blocked Kiosk'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('Kiosk limit reached', str(response.data))
        self.assertFalse(Kiosk.objects.filter(branch=self.branch, name='Blocked Kiosk').exists())

    def test_owner_lists_kiosks(self):
        Kiosk.objects.create(
            branch=self.branch,
            name='Counter 1',
            pin='123456',
            qr_secret=generate_qr_secret(),
        )
        response = self.client.get(self.base_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']), 1)

    def test_other_owner_cannot_create_kiosk(self):
        other_token = RefreshToken.for_user(self.other_owner)
        other_client = APIClient()
        other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = other_client.post(self.base_url, {'name': 'Hack Kiosk'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_activate_with_pin(self):
        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Lobby',
            pin='482910',
            qr_secret=generate_qr_secret(),
        )
        anon = APIClient()
        response = anon.post(
            '/api/kiosk/activate/',
            {'pin': '482910', 'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('kiosk_token', response.data['data'])
        self.assertEqual(response.data['data']['kiosk']['id'], str(kiosk.id))

    def test_activate_with_qr_secret(self):
        secret = generate_qr_secret()
        Kiosk.objects.create(
            branch=self.branch,
            name='QR Kiosk',
            pin='111111',
            qr_secret=secret,
        )
        anon = APIClient()
        response = anon.post('/api/kiosk/activate/', {'qr_secret': secret}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('kiosk_token', response.data['data'])

    def test_kiosk_heartbeat(self):
        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Beat',
            pin='222222',
            qr_secret=generate_qr_secret(),
        )
        device = APIClient()
        device.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(kiosk)}')
        response = device.post('/api/kiosk/heartbeat/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        kiosk.refresh_from_db()
        self.assertIsNotNone(kiosk.last_sync)

    def test_deactivated_kiosk_cannot_activate(self):
        Kiosk.objects.create(
            branch=self.branch,
            name='Off',
            pin='333333',
            qr_secret=generate_qr_secret(),
            status=Kiosk.Status.INACTIVE,
        )
        anon = APIClient()
        response = anon.post(
            '/api/kiosk/activate/',
            {'pin': '333333', 'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_verify_pin_succeeds_for_active_device(self):
        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Logout Gate',
            pin='482910',
            qr_secret=generate_qr_secret(),
        )
        device = APIClient()
        device.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(kiosk)}')
        response = device.post('/api/kiosk/verify-pin/', {'pin': '482910'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['verified'])

    def test_verify_pin_rejects_wrong_pin(self):
        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Logout Gate 2',
            pin='482910',
            qr_secret=generate_qr_secret(),
        )
        device = APIClient()
        device.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(kiosk)}')
        response = device.post('/api/kiosk/verify-pin/', {'pin': '000000'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_verify_pin_requires_kiosk_token(self):
        anon = APIClient()
        response = anon.post('/api/kiosk/verify-pin/', {'pin': '482910'}, format='json')
        # Unauthenticated device requests are denied (403 from IsKioskDevice / DRF).
        self.assertIn(
            response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )


class KioskMenuAndOrderTests(KioskPhase2Mixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kiosk-order-owner',
            email='kiosk-order-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Order Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Kiosk Order Place',
            slug='kiosk-order-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kiosk-order-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
            accepts_takeaway=True,
        )
        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Order Kiosk',
            pin='654321',
            qr_secret=generate_qr_secret(),
        )
        self.menu_item = self._create_menu_item(self.branch)
        self.device = self._kiosk_client(self.kiosk)

    def test_kiosk_menu_returns_branch_categories(self):
        response = self.device.get('/api/kiosk/menu/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(len(response.data['data']), 1)
        self.assertEqual(response.data['data'][0]['name'], 'Mains')
        self.assertEqual(len(response.data['data'][0]['items']), 1)

    def test_kiosk_creates_takeaway_order(self):
        payload = self._order_payload(self.menu_item)
        response = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data['data']
        self.assertEqual(data['order_source'], 'kiosk')
        self.assertEqual(data['service_type'], 'takeaway')
        self.assertIsNotNone(data['token_number'])
        order = Order.objects.get(id=data['id'])
        self.assertEqual(order.kiosk_id, self.kiosk.id)
        self.assertEqual(order.items.count(), 1)

    def test_kiosk_creates_dine_in_order_with_table(self):
        payload = self._order_payload(self.menu_item, service_type='dine_in')
        response = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data['data']
        self.assertEqual(data['service_type'], 'dine_in')
        self.assertTrue(data['table_number'])

    def test_kiosk_order_idempotency(self):
        key = str(uuid.uuid4())
        payload = self._order_payload(self.menu_item, idempotency_key=key)
        first = self.device.post('/api/kiosk/orders/', payload, format='json')
        second = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data['data']['id'], second.data['data']['id'])
        self.assertEqual(
            Order.objects.filter(
                kiosk=self.kiosk,
                order_source=Order.OrderSource.KIOSK,
            ).count(),
            1,
        )

    def test_kiosk_order_rejects_invalid_item(self):
        payload = self._order_payload(self.menu_item)
        payload['items'][0]['menu_item_id'] = 99999
        response = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class KioskPaymentTests(KioskPhase2Mixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kiosk-pay-owner',
            email='kiosk-pay-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Pay Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Kiosk Pay Place',
            slug='kiosk-pay-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kiosk-pay-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
            accepts_takeaway=True,
            kiosk_upi_vpa='merchant@upi',
        )
        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Pay Kiosk',
            pin='112233',
            qr_secret=generate_qr_secret(),
        )
        self.menu_item = self._create_menu_item(self.branch, price='200.00')
        self.device = self._kiosk_client(self.kiosk)

    def test_payment_config_returns_razorpay_flags(self):
        with patch.dict('os.environ', RAZORPAY_ENV, clear=False):
            response = self.device.get('/api/kiosk/payments/config/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['razorpay_enabled'])
        self.assertEqual(response.data['data']['razorpay_key_id'], 'rzp_test_key')
        self.assertTrue(response.data['data']['webhook_secret_configured'])

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.kiosk_payment_views.create_razorpay_order', return_value='order_kiosk_upi')
    def test_acknowledge_rejects_upi_session(self, _mock_create_order):
        initiate = self.device.post(
            '/api/kiosk/payments/initiate/',
            {'amount': '210.00', 'payment_method': 'upi'},
            format='json',
        )
        self.assertEqual(initiate.status_code, status.HTTP_201_CREATED)
        session_id = initiate.data['data']['id']
        self.assertEqual(initiate.data['data']['upi_uri'], '')
        self.assertTrue(initiate.data['data']['razorpay_enabled'])

        ack = self.device.post(
            f'/api/kiosk/payments/{session_id}/acknowledge/',
            {},
            format='json',
        )
        self.assertEqual(ack.status_code, status.HTTP_400_BAD_REQUEST)
        session = KioskPaymentSession.objects.get(id=session_id)
        self.assertEqual(session.status, KioskPaymentSession.Status.PENDING)

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.kiosk_payment_views.create_razorpay_order', return_value='order_kiosk_verify')
    def test_verify_marks_session_paid_and_allows_order(self, _mock_create_order):
        initiate = self.device.post(
            '/api/kiosk/payments/initiate/',
            {'amount': '210.00', 'payment_method': 'upi'},
            format='json',
        )
        session_id = initiate.data['data']['id']
        payment_id = 'pay_kiosk_verify'
        signature = _payment_signature(
            'order_kiosk_verify',
            payment_id,
            RAZORPAY_ENV['RAZORPAY_KEY_SECRET'],
        )
        verify = self.device.post(
            f'/api/kiosk/payments/{session_id}/verify/',
            {
                'razorpay_order_id': 'order_kiosk_verify',
                'razorpay_payment_id': payment_id,
                'razorpay_signature': signature,
            },
            format='json',
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        self.assertEqual(verify.data['data']['status'], 'paid')

        order_payload = self._order_payload(
            self.menu_item,
            payment_method='upi',
            payment_session_id=session_id,
        )
        order_res = self.device.post('/api/kiosk/orders/', order_payload, format='json')
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(order_res.data['data']['payment_status'], 'paid')

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.kiosk_payment_views.create_razorpay_order', return_value='order_kiosk_webhook')
    def test_webhook_marks_session_paid_idempotently(self, _mock_create_order):
        initiate = self.device.post(
            '/api/kiosk/payments/initiate/',
            {'amount': '210.00', 'payment_method': 'card'},
            format='json',
        )
        session_id = initiate.data['data']['id']
        body = json.dumps({
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_webhook_kiosk',
                        'order_id': 'order_kiosk_webhook',
                    }
                }
            },
        }).encode()
        signature = _webhook_signature(body, RAZORPAY_ENV['RAZORPAY_WEBHOOK_SECRET'])
        client = APIClient()
        first = client.post(
            '/api/kiosk/payments/razorpay/webhook/',
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertTrue(first.data['data']['handled'])

        session = KioskPaymentSession.objects.get(id=session_id)
        self.assertEqual(session.status, KioskPaymentSession.Status.PAID)
        self.assertEqual(session.razorpay_payment_id, 'pay_webhook_kiosk')

        second = client.post(
            '/api/kiosk/payments/razorpay/webhook/',
            data=body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertTrue(second.data['data']['handled'])
        self.assertEqual(
            KioskPaymentSession.objects.filter(
                id=session_id,
                status=KioskPaymentSession.Status.PAID,
            ).count(),
            1,
        )

    @patch.dict('os.environ', RAZORPAY_ENV, clear=False)
    @patch('rb.kiosk_payment_views.create_razorpay_order', return_value='order_kiosk_poll')
    @patch('rb.kiosk_razorpay.requests.get')
    def test_poll_sync_marks_session_paid_from_razorpay_order(self, mock_get, _mock_create_order):
        initiate = self.device.post(
            '/api/kiosk/payments/initiate/',
            {'amount': '210.00', 'payment_method': 'upi'},
            format='json',
        )
        session_id = initiate.data['data']['id']

        class MockResponse:
            def __init__(self, status_code, payload):
                self.status_code = status_code
                self._payload = payload

            def json(self):
                return self._payload

        mock_get.side_effect = [
            MockResponse(200, {'status': 'paid'}),
            MockResponse(200, {'items': [{'id': 'pay_poll_kiosk'}]}),
        ]

        detail = self.device.get(f'/api/kiosk/payments/{session_id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['data']['status'], 'paid')
        self.assertEqual(detail.data['data']['razorpay_payment_id'], 'pay_poll_kiosk')

    def test_cash_order_without_payment_session(self):
        order_payload = self._order_payload(self.menu_item, payment_method='cash')
        order_res = self.device.post('/api/kiosk/orders/', order_payload, format='json')
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(id=order_res.data['data']['id'])
        self.assertEqual(order.payment_method, 'cash')

    def test_digital_order_requires_payment_session(self):
        payload = self._order_payload(self.menu_item, payment_method='card')
        response = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class KioskKdsQueueTests(KioskPhase2Mixin, APITestCase):
    def setUp(self):
        from rb.models import RestaurantStaff

        self.owner = UserModel.objects.create_user(
            username='kiosk-kds-owner',
            email='kiosk-kds-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='KDS Owner',
        )
        self.staff_user = UserModel.objects.create_user(
            username='kiosk-kds-staff',
            email='kiosk-kds-staff@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='KDS Staff',
        )
        self.restaurant = Restaurant.objects.create(
            name='Kiosk KDS Place',
            slug='kiosk-kds-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kiosk-kds-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
            accepts_takeaway=True,
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
            permissions={'kds': True, 'takeaway': True},
        )
        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='KDS Kiosk',
            pin='445566',
            qr_secret=generate_qr_secret(),
        )
        self.menu_item = self._create_menu_item(self.branch)
        self.device = self._kiosk_client(self.kiosk)
        staff_token = RefreshToken.for_user(self.staff_user)
        self.staff_client = APIClient()
        self.staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        self.kds_base = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds'
        )

    def test_kiosk_dine_in_order_appears_on_kds_queue(self):
        payload = self._order_payload(self.menu_item, service_type='dine_in')
        create_res = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        order_id = create_res.data['data']['id']

        queue_res = self.staff_client.get(f'{self.kds_base}/queue/')
        self.assertEqual(queue_res.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in queue_res.data['data']]
        self.assertIn(order_id, ids)

        status_res = self.staff_client.patch(
            f'{self.kds_base}/orders/{order_id}/status/',
            {'status': 'accepted', 'version': 0, 'prep_minutes': 15},
            format='json',
        )
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertEqual(status_res.data['data']['status'], 'accepted')
