from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from rb.models import CustomerProfile, OTP

User = get_user_model()


class CustomerAuthOnboardingRoutingTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.register_url = '/api/auth/customer/register/'
        self.verify_url = '/api/auth/customer/verify-otp/'

    def _create_otp(self, email: str, otp_code: str = '123456'):
        OTP.objects.filter(email__iexact=email, is_used=False).update(is_used=True)
        return OTP.objects.create(
            email=email.lower(),
            otp=otp_code,
            expires_at=timezone.now() + timedelta(minutes=10),
        )

    def _verify(self, email: str, otp_code: str = '123456'):
        self._create_otp(email, otp_code)
        return self.client.post(
            self.verify_url,
            {'email': email, 'otp': otp_code},
            format='json',
        )

    def test_register_returns_is_new_user_true_on_success(self):
        response = self.client.post(
            self.register_url,
            {
                'full_name': 'New Customer',
                'email': 'new_customer_routing@test.com',
                'phone': '9876543210',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['is_new_user'])

    def test_register_duplicate_email_does_not_include_is_new_user(self):
        User.objects.create_user(
            username='existing_routing@test.com',
            email='existing_routing@test.com',
            password='pass12345',
            full_name='Existing',
            role='customer',
        )
        response = self.client.post(
            self.register_url,
            {
                'full_name': 'Duplicate',
                'email': 'existing_routing@test.com',
                'phone': '9876543211',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn('is_new_user', response.data)

    def test_verify_new_user_within_grace_incomplete_onboarding_is_new_user_true(self):
        user = User.objects.create_user(
            username='grace_new@test.com',
            email='grace_new@test.com',
            password='pass12345',
            full_name='Grace New',
            role='customer',
        )
        CustomerProfile.objects.create(user=user)

        response = self._verify('grace_new@test.com')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['is_new_user'])

    def test_verify_user_past_grace_window_is_new_user_false(self):
        user = User.objects.create_user(
            username='past_grace@test.com',
            email='past_grace@test.com',
            password='pass12345',
            full_name='Past Grace',
            role='customer',
        )
        CustomerProfile.objects.create(user=user)
        User.objects.filter(pk=user.pk).update(
            created_at=timezone.now() - timedelta(hours=25),
        )

        response = self._verify('past_grace@test.com')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['is_new_user'])

    def test_verify_within_grace_complete_onboarding_is_new_user_false(self):
        user = User.objects.create_user(
            username='complete_onboard@test.com',
            email='complete_onboard@test.com',
            password='pass12345',
            full_name='Complete',
            role='customer',
        )
        CustomerProfile.objects.create(
            user=user,
            preferred_city='Mumbai',
            cuisine_preferences=['North Indian', 'Chinese', 'Italian'],
        )

        response = self._verify('complete_onboard@test.com')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['is_new_user'])

    def test_verify_existing_old_account_incomplete_onboarding_is_new_user_false(self):
        user = User.objects.create_user(
            username='old_incomplete@test.com',
            email='old_incomplete@test.com',
            password='pass12345',
            full_name='Old Incomplete',
            role='customer',
        )
        CustomerProfile.objects.create(user=user, preferred_city='', cuisine_preferences=[])
        User.objects.filter(pk=user.pk).update(
            created_at=timezone.now() - timedelta(days=30),
        )

        response = self._verify('old_incomplete@test.com')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['is_new_user'])
