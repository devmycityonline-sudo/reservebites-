from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import CustomerProfile

User = get_user_model()


class CustomerProfilePreferencesTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='profile_prefs_customer',
            email='profile_prefs_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Prefs Customer',
            phone='9876543210',
        )
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_profile_update_persists_city_and_cuisines(self):
        response = self.client.patch(
            '/api/profile/',
            {
                'preferred_city': 'Ahmedabad',
                'cuisine_preferences': ['North Indian', 'Chinese', 'Desserts'],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['preferred_city'], 'Ahmedabad')
        self.assertEqual(
            response.data['cuisine_preferences'],
            ['North Indian', 'Chinese', 'Desserts'],
        )

        profile = CustomerProfile.objects.get(user=self.customer)
        self.assertEqual(profile.preferred_city, 'Ahmedabad')
        self.assertEqual(profile.cuisine_preferences, ['North Indian', 'Chinese', 'Desserts'])

    def test_profile_update_name_phone_only_unchanged(self):
        response = self.client.patch(
            '/api/profile/',
            {'full_name': 'Updated Name', 'phone': '9123456789'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['user']['full_name'], 'Updated Name')
        self.assertEqual(response.data['user']['phone'], '9123456789')
        self.assertEqual(response.data['preferred_city'], '')
        self.assertEqual(response.data['cuisine_preferences'], [])

        self.customer.refresh_from_db()
        self.assertEqual(self.customer.full_name, 'Updated Name')
        self.assertEqual(self.customer.phone, '9123456789')

    def test_profile_rejects_garbage_name_and_phone(self):
        response = self.client.patch(
            '/api/profile/',
            {'full_name': '!!!', 'phone': '12345'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('full_name', response.data)
        self.assertIn('phone', response.data)

    def test_profile_rejects_future_and_unrealistic_dob(self):
        from datetime import date, timedelta

        future = (date.today() + timedelta(days=1)).isoformat()
        too_old = date(date.today().year - 150, 1, 1).isoformat()
        for dob in (future, too_old):
            response = self.client.patch(
                '/api/profile/',
                {'date_of_birth': dob},
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, dob)
            self.assertIn('date_of_birth', response.data)

    def test_profile_accepts_country_code_phone_and_blank_phone(self):
        ok = self.client.patch(
            '/api/profile/',
            {'phone': '+919876543210'},
            format='json',
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(ok.data['user']['phone'], '9876543210')

        cleared = self.client.patch('/api/profile/', {'phone': ''}, format='json')
        self.assertEqual(cleared.status_code, status.HTTP_200_OK)
        self.assertEqual(cleared.data['user']['phone'], '')

    def test_profile_get_includes_preferences(self):
        profile = CustomerProfile.objects.create(
            user=self.customer,
            preferred_city='Mumbai',
            cuisine_preferences=['Italian'],
        )

        response = self.client.get('/api/profile/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['preferred_city'], 'Mumbai')
        self.assertEqual(response.data['cuisine_preferences'], ['Italian'])
        self.assertIn('user', response.data)
        self.assertIn('loyalty', response.data)
        self.assertIn('addresses', response.data)
