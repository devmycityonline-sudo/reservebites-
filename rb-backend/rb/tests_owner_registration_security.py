"""
Security/reliability tests for owner registration hardening.

Manual rollback verification (FIX 3):
1. Temporarily raise inside OwnerRegisterSerializer.create() after restaurant save.
2. Submit a registration via POST /api/owner/register/.
3. Confirm no Restaurant/Branch/Notification rows persist for that attempt.
4. Note: uploaded media files may remain on disk (non-transactional storage).

Legacy token note (case 6):
  Backfill is a management command and is not run in test setup. These tests
  assert current pre-backfill behavior: expires_at=NULL + used_at=NULL remains
  valid until first successful fetch.
"""

from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from rb.models import OTP, Branch, Notification, Restaurant
from rb.owner_application_tokens import APPLICATION_VIEW_TOKEN_TTL, issue_application_view_token
from rb.otp_delivery import generate_otp_code

User = get_user_model()

VIEW_TOKEN_FAILURE_MESSAGE = 'Invalid or expired verification code.'
VIEW_TOKEN_THROTTLE_MESSAGE = 'Too many requests. Please try again later.'
APPLICATION_VIEW_NOT_FOUND_MESSAGE = 'Application not found.'

LOCMEM_CACHE = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'owner-registration-security-tests',
    },
}


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    CACHES=LOCMEM_CACHE,
)
class OwnerApplicationViewTokenSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='owner@example.com',
            email='owner@example.com',
            full_name='Owner',
            role=User.Role.RESTAURANT_OWNER,
            auth_provider=User.AuthProvider.EMAIL_OTP,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Bistro',
            approval_status=Restaurant.ApprovalStatus.PENDING,
            fssai_number='12345678901234',
            pan_number='ABCDE1234F',
        )
        issue_application_view_token(self.restaurant)
        self.restaurant.refresh_from_db()
        self.view_token = str(self.restaurant.application_view_token)

    def _create_otp(self, email='owner@example.com', otp_code=None):
        return OTP.objects.create(
            email=email,
            otp=otp_code or generate_otp_code(),
            expires_at=timezone.now() + timedelta(minutes=10),
        )

    def _expire_current_token(self):
        self.restaurant.application_view_token_expires_at = timezone.now() - timedelta(minutes=1)
        self.restaurant.application_view_token_used_at = None
        self.restaurant.save(
            update_fields=['application_view_token_expires_at', 'application_view_token_used_at']
        )
        self.restaurant.refresh_from_db()

    def test_view_token_recovery_requires_otp(self):
        response = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'owner@example.com'},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], VIEW_TOKEN_FAILURE_MESSAGE)

    def test_view_token_recovery_issues_short_lived_token(self):
        otp = self._create_otp()
        response = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'owner@example.com', 'otp': otp.otp},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn('view_token', response.data)
        self.assertEqual(response.data.get('expires_in_minutes'), 15)

    def test_full_application_view_token_recovery_happy_path(self):
        self._expire_current_token()
        expired_token = str(self.restaurant.application_view_token)

        expired_get = self.client.get(f'/api/owner/application-view/{expired_token}/')
        self.assertEqual(expired_get.status_code, 404)
        self.assertEqual(expired_get.data['detail'], APPLICATION_VIEW_NOT_FOUND_MESSAGE)
        self.assertNotIn('restaurant_name', expired_get.data)

        with patch('rb.serializers.deliver_otp_email') as mock_deliver:
            send_response = self.client.post(
                '/api/auth/owner/send-otp/',
                {'email': 'owner@example.com'},
                format='json',
            )
        self.assertEqual(send_response.status_code, 200)
        self.assertEqual(send_response.data.get('message'), 'OTP sent')
        mock_deliver.assert_called_once()

        otp = OTP.objects.filter(email__iexact='owner@example.com', is_used=False).latest('created_at')

        before_issue = timezone.now()
        recover_response = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'owner@example.com', 'otp': otp.otp},
            format='json',
        )
        after_issue = timezone.now()
        self.assertEqual(recover_response.status_code, 200)
        new_token = recover_response.data['view_token']
        self.assertEqual(recover_response.data.get('expires_in_minutes'), 15)
        self.assertNotEqual(new_token, expired_token)

        self.restaurant.refresh_from_db()
        self.assertEqual(str(self.restaurant.application_view_token), new_token)
        self.assertIsNone(self.restaurant.application_view_token_used_at)
        self.assertIsNotNone(self.restaurant.application_view_token_expires_at)
        expected_low = before_issue + APPLICATION_VIEW_TOKEN_TTL - timedelta(seconds=5)
        expected_high = after_issue + APPLICATION_VIEW_TOKEN_TTL + timedelta(seconds=5)
        self.assertGreaterEqual(self.restaurant.application_view_token_expires_at, expected_low)
        self.assertLessEqual(self.restaurant.application_view_token_expires_at, expected_high)

        detail_response = self.client.get(f'/api/owner/application-view/{new_token}/')
        self.assertEqual(detail_response.status_code, 200)
        self.assertEqual(detail_response.data['restaurant_name'], 'Test Bistro')
        self.assertEqual(detail_response.data['email'], 'owner@example.com')

        self.restaurant.refresh_from_db()
        self.assertIsNotNone(self.restaurant.application_view_token_used_at)

    def test_application_view_token_is_single_use(self):
        response = self.client.get(f'/api/owner/application-view/{self.view_token}/')
        self.assertEqual(response.status_code, 200)

        self.restaurant.refresh_from_db()
        self.assertIsNotNone(self.restaurant.application_view_token_used_at)

        response = self.client.get(f'/api/owner/application-view/{self.view_token}/')
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data['detail'], APPLICATION_VIEW_NOT_FOUND_MESSAGE)

    def test_expired_application_view_token_rejected(self):
        self.restaurant.application_view_token_expires_at = timezone.now() - timedelta(minutes=1)
        self.restaurant.application_view_token_used_at = None
        self.restaurant.save(
            update_fields=['application_view_token_expires_at', 'application_view_token_used_at']
        )

        response = self.client.get(f'/api/owner/application-view/{self.view_token}/')
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data['detail'], APPLICATION_VIEW_NOT_FOUND_MESSAGE)

    def test_wrong_otp_does_not_issue_token_or_enumerate(self):
        original_token = str(self.restaurant.application_view_token)
        self._create_otp(otp_code='654321')

        response = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'owner@example.com', 'otp': '000000'},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], VIEW_TOKEN_FAILURE_MESSAGE)
        self.assertNotIn('view_token', response.data)

        # Same generic message for a nonexistent email (no enumeration).
        missing_response = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'nobody@example.com', 'otp': '123456'},
            format='json',
        )
        self.assertEqual(missing_response.status_code, 400)
        self.assertEqual(missing_response.data['detail'], VIEW_TOKEN_FAILURE_MESSAGE)

        self.restaurant.refresh_from_db()
        self.assertEqual(str(self.restaurant.application_view_token), original_token)

    def test_application_view_token_issue_rate_limited_per_email(self):
        self._create_otp(otp_code='111111')

        for _ in range(5):
            response = self.client.post(
                '/api/owner/application-view-token/',
                {'email': 'owner@example.com', 'otp': '000000'},
                format='json',
            )
            self.assertEqual(response.status_code, 400)

        limited = self.client.post(
            '/api/owner/application-view-token/',
            {'email': 'owner@example.com', 'otp': '000000'},
            format='json',
        )
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.data.get('error') or limited.data.get('message'), VIEW_TOKEN_THROTTLE_MESSAGE)
        self.assertNotIn('view_token', limited.data)

    def test_application_view_fetch_rate_limited_per_ip(self):
        # Rate limit is evaluated before token validity, so unique unknown tokens still count.
        for _ in range(30):
            response = self.client.get(f'/api/owner/application-view/{uuid4()}/')
            self.assertEqual(response.status_code, 404)

        limited = self.client.get(f'/api/owner/application-view/{uuid4()}/')
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.data.get('error') or limited.data.get('message'), VIEW_TOKEN_THROTTLE_MESSAGE)

    def test_legacy_null_expiry_token_valid_until_first_use(self):
        """Pre-backfill behavior: expires_at NULL remains valid once (used_at still null)."""
        self.restaurant.application_view_token_expires_at = None
        self.restaurant.application_view_token_used_at = None
        self.restaurant.save(
            update_fields=['application_view_token_expires_at', 'application_view_token_used_at']
        )
        legacy_token = str(self.restaurant.application_view_token)

        first = self.client.get(f'/api/owner/application-view/{legacy_token}/')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data['restaurant_name'], 'Test Bistro')

        self.restaurant.refresh_from_db()
        self.assertIsNotNone(self.restaurant.application_view_token_used_at)

        second = self.client.get(f'/api/owner/application-view/{legacy_token}/')
        self.assertEqual(second.status_code, 404)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    CACHES=LOCMEM_CACHE,
)
class OwnerRegisterAtomicityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='newowner@example.com',
            email='newowner@example.com',
            full_name='New Owner',
            role=User.Role.RESTAURANT_OWNER,
            auth_provider=User.AuthProvider.EMAIL_OTP,
        )
        self.client.force_authenticate(user=self.owner)

    def _minimal_registration_payload(self):
        fssai_doc = SimpleUploadedFile('fssai.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        pan_doc = SimpleUploadedFile('pan.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        cheque_doc = SimpleUploadedFile('cheque.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        return {
            'full_name': 'New Owner',
            'phone': '9876543210',
            'restaurant_name': 'Atomic Test Kitchen',
            'cuisine_types': '["Indian"]',
            'service_types': '["delivery"]',
            'operating_hours': '{"monday":{"is_open":true,"open":"10:00","close":"22:00"}}',
            'address_line1': '12 MG Road',
            'locality': 'Satellite',
            'city': 'Ahmedabad',
            'state': 'Gujarat',
            'pincode': '380015',
            'fssai_number': '12345678901234',
            'fssai_expiry': '2030-12-31',
            'fssai_document': fssai_doc,
            'pan_number': 'ABCDE1234F',
            'pan_document': pan_doc,
            'bank_account_number': '1234567890',
            'ifsc_code': 'HDFC0001234',
            'account_holder_name': 'New Owner',
            'cancelled_cheque': cheque_doc,
        }

    def test_registration_rolls_back_when_branch_creation_fails(self):
        payload = self._minimal_registration_payload()
        with patch(
            'rb.serializers.OwnerRegisterSerializer._unique_branch_code',
            side_effect=RuntimeError('simulated branch failure'),
        ):
            response = self.client.post('/api/owner/register/', payload, format='multipart')

        self.assertEqual(response.status_code, 500)
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())
        self.assertEqual(Branch.objects.filter(restaurant__name='Atomic Test Kitchen').count(), 0)
        self.assertEqual(
            Notification.objects.filter(type='new_restaurant_application').count(),
            0,
        )

    def test_register_rejects_special_chars_in_address(self):
        payload = self._minimal_registration_payload()
        # Floor/tower maps into address_line1 on submit (shop + floor).
        payload['address_line1'] = '@$#%^floor'
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('address_line1', response.data)
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_expired_fssai(self):
        payload = self._minimal_registration_payload()
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        payload['fssai_expiry'] = yesterday
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('fssai_expiry', response.data)
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_invalid_gst(self):
        payload = self._minimal_registration_payload()
        payload['gst_number'] = 'GHGHDFHDFHKLGHK'
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('gst_number', response.data)
        self.assertIn(
            'valid 15-character GST',
            ' '.join(str(m) for m in response.data['gst_number']),
        )
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_invalid_bank_details(self):
        payload = self._minimal_registration_payload()
        payload['bank_account_number'] = '1' * 60
        payload['ifsc_code'] = 'DGSDJKGLSDF'
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('bank_account_number', response.data)
        self.assertIn('ifsc_code', response.data)
        self.assertIn(
            '9–18 digits',
            ' '.join(str(m) for m in response.data['bank_account_number']),
        )
        self.assertIn(
            'valid 11-character IFSC',
            ' '.join(str(m) for m in response.data['ifsc_code']),
        )
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_overlapping_slots(self):
        import json

        payload = self._minimal_registration_payload()
        aadhar_doc = SimpleUploadedFile('aadhar.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        payload['aadhar_number'] = '123456789012'
        payload['aadhar_document'] = aadhar_doc
        payload['operating_hours'] = json.dumps({
            'monday': {
                'is_open': True,
                'slots': [
                    {'open': '10:00', 'close': '22:00'},
                    {'open': '12:00', 'close': '17:00'},
                ],
            },
            'tuesday': {'is_open': False, 'slots': []},
            'wednesday': {'is_open': False, 'slots': []},
            'thursday': {'is_open': False, 'slots': []},
            'friday': {'is_open': False, 'slots': []},
            'saturday': {'is_open': False, 'slots': []},
            'sunday': {'is_open': False, 'slots': []},
        })
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('operating_hours', response.data)
        self.assertIn(
            'overlap',
            ' '.join(str(m) for m in response.data['operating_hours']).lower(),
        )
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_too_many_menu_images(self):
        payload = self._minimal_registration_payload()
        aadhar_doc = SimpleUploadedFile('aadhar.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        payload['aadhar_number'] = '123456789012'
        payload['aadhar_document'] = aadhar_doc
        png_bytes = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f'
            b'\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        payload['menu_images'] = [
            SimpleUploadedFile(f'menu-{i}.png', png_bytes, content_type='image/png')
            for i in range(16)
        ]
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        body = str(response.data).lower()
        self.assertTrue(
            'menu_images' in body or 'maximum' in body or '15' in body,
            msg=f'Expected menu image count error, got: {response.data}',
        )
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())

    def test_register_rejects_phone_starting_with_zero(self):
        payload = self._minimal_registration_payload()
        aadhar_doc = SimpleUploadedFile('aadhar.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        payload['aadhar_number'] = '123456789012'
        payload['aadhar_document'] = aadhar_doc
        payload['phone'] = '0623945617'
        response = self.client.post('/api/owner/register/', payload, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', response.data)
        body = ' '.join(str(m) for m in response.data['phone']).lower()
        self.assertTrue(
            '6' in body or 'starting' in body or 'mobile' in body,
            msg=f'Expected Indian mobile start-digit error, got: {response.data}',
        )
        self.assertFalse(Restaurant.objects.filter(name='Atomic Test Kitchen').exists())
