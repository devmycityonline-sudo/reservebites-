"""Public walk-in queue join validation."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from rb.models import Branch, Restaurant, User, WalkInQueue

UserModel = get_user_model()


class WalkInJoinValidationTests(APITestCase):
    def setUp(self):
        owner = UserModel.objects.create_user(
            username='walkin-join-owner',
            email='walkin-join-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        restaurant = Restaurant.objects.create(
            owner=owner,
            name='Walk-In Cafe',
            slug='walkin-cafe',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code='walkin-main',
            is_active=True,
            is_primary=True,
        )
        self.client = APIClient()
        self.url = f'/api/walkin/{self.branch.id}/join/'

    def _payload(self, **overrides):
        data = {
            'guest_name': 'Priya Sharma',
            'guest_phone': '9876543210',
            'party_size': 2,
            'notes': 'Window seat if possible',
        }
        data.update(overrides)
        return data

    def test_valid_join_succeeds(self):
        response = self.client.post(self.url, self._payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data.get('success'))
        entry = WalkInQueue.objects.get(token=response.data['data']['token'])
        self.assertEqual(entry.guest_name, 'Priya Sharma')
        self.assertEqual(entry.guest_phone, '9876543210')
        self.assertEqual(entry.party_size, 2)

    def test_garbage_phone_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(guest_phone='not-a-phone'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', str(response.data).lower())
        self.assertFalse(WalkInQueue.objects.filter(branch=self.branch).exists())

    def test_short_phone_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(guest_phone='12345'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_numeric_only_name_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(guest_name='12345'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', str(response.data).lower())

    def test_symbol_only_name_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(guest_name='@@@!!!'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_party_size_30_accepted(self):
        response = self.client.post(
            self.url,
            self._payload(party_size=30),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['party_size'], 30)

    def test_party_size_above_max_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(party_size=51),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_invalid_mobile_prefix_rejected(self):
        for phone in ('0000000000', '1111111111', '0123456789'):
            with self.subTest(phone=phone):
                response = self.client.post(
                    self.url,
                    self._payload(guest_phone=phone),
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn('phone', str(response.data).lower())

    def test_notes_too_long_rejected(self):
        response = self.client.post(
            self.url,
            self._payload(notes='x' * 301),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('notes', str(response.data).lower())

    def test_phone_normalized_to_digits(self):
        response = self.client.post(
            self.url,
            self._payload(guest_phone='98765-43210'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['guest_phone'], '9876543210')
