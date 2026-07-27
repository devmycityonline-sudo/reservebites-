from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from rb.call_waiter_services import call_waiter_cache_key, resolve_call_waiter_user_ids
from rb.models import Branch, Notification, Restaurant, RestaurantStaff, Table, User


@override_settings(
    CACHES={
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'call-waiter-tests',
        }
    }
)
class CallWaiterTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner = User.objects.create_user(
            username='cw_owner',
            email='cw_owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='CW Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Call Waiter Rest',
            slug='call-waiter-rest',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='cw-branch',
            name='Main',
            is_active=True,
        )
        self.waiter_user = User.objects.create_user(
            username='cw_waiter',
            email='cw_waiter@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='CW Waiter',
        )
        self.manager_user = User.objects.create_user(
            username='cw_manager',
            email='cw_manager@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='CW Manager',
        )
        self.waiter = RestaurantStaff.objects.create(
            user=self.waiter_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions={
                'orders': True,
                'tables': True,
                'menu': False,
                'reservations': False,
                'takeaway': False,
                'pos': False,
                'kds': False,
                'inventory': False,
            },
            is_active=True,
        )
        self.manager = RestaurantStaff.objects.create(
            user=self.manager_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions={
                'orders': True,
                'tables': True,
                'menu': True,
                'reservations': True,
                'takeaway': True,
                'pos': True,
                'kds': True,
                'inventory': True,
            },
            is_active=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='CW1',
            capacity=4,
            status=Table.Status.OCCUPIED,
            assigned_waiter=self.waiter,
        )
        self.client = APIClient()
        self.url = f'/api/table/{self.table.qr_token}/call-waiter/'

    def test_assigned_table_notifies_waiter_only(self):
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['target_mode'], 'assigned')
        notices = Notification.objects.filter(type=Notification.NotificationType.WAITER_CALLED)
        self.assertEqual(notices.count(), 1)
        self.assertEqual(notices.first().user_id, self.waiter_user.id)

    def test_unassigned_notifies_managers_and_owner(self):
        self.table.assigned_waiter = None
        self.table.save(update_fields=['assigned_waiter'])
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['target_mode'], 'unassigned')
        user_ids = set(
            Notification.objects.filter(
                type=Notification.NotificationType.WAITER_CALLED
            ).values_list('user_id', flat=True)
        )
        self.assertIn(self.owner.id, user_ids)
        self.assertIn(self.manager_user.id, user_ids)
        self.assertNotIn(self.waiter_user.id, user_ids)

    def test_cooldown_returns_429(self):
        first = self.client.post(self.url, {}, format='json')
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        second = self.client.post(self.url, {}, format='json')
        self.assertEqual(second.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertGreater(second.data['data']['retry_after_seconds'], 0)
        self.assertLessEqual(second.data['data']['retry_after_seconds'], 60)

    def test_resolve_targets_assigned(self):
        user_ids, mode = resolve_call_waiter_user_ids(self.table)
        self.assertEqual(mode, 'assigned')
        self.assertEqual(user_ids, {self.waiter_user.id})

    def tearDown(self):
        cache.delete(call_waiter_cache_key(self.table.id))
        cache.clear()
