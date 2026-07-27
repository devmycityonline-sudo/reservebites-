from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, RestaurantStaff, User
from rb.staff_realtime import notify_staff_user, staff_user_group_name


class StaffRealtimeTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='rt_owner',
            email='rt_owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Realtime Restaurant',
            slug='realtime-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='rt-branch',
            name='Main',
            is_active=True,
        )
        self.staff_user = User.objects.create_user(
            username='rt_staff',
            email='rt_staff@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='RT Staff',
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions={
                'orders': True,
                'menu': False,
                'tables': True,
                'reservations': False,
                'takeaway': False,
                'pos': False,
                'kds': False,
                'inventory': False,
            },
            is_active=True,
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.staff_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_staff_user_group_name(self):
        self.assertEqual(staff_user_group_name(42), 'staff_user_42')

    def test_notify_staff_user_returns_true_with_channel_layer(self):
        ok = notify_staff_user(
            self.staff_user.id,
            {
                'type': 'staff.ping',
                'message': 'test',
                'sent_at': timezone.now().isoformat(),
                'user_id': self.staff_user.id,
            },
        )
        self.assertTrue(ok)

    def test_realtime_ping_endpoint(self):
        response = self.client.post('/api/staff/realtime/ping/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertTrue(response.data['data']['delivered_to_channel_layer'])
        self.assertEqual(response.data['data']['payload']['type'], 'staff.ping')

    def test_realtime_ping_requires_staff(self):
        owner_client = APIClient()
        owner_token = RefreshToken.for_user(self.owner)
        owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        response = owner_client.post('/api/staff/realtime/ping/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
