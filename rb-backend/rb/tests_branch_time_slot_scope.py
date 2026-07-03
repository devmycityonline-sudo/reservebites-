import datetime

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, Branch, Restaurant, TimeSlot, User

UserModel = get_user_model()


class BranchTimeSlotAreaScopeTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='slot_scope_super',
            email='slot_scope_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Super Admin',
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='slot_scope_area',
            email='slot_scope_area@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
            full_name='Pune Area Admin',
        )
        self.area_admin = AreaAdmin.objects.create(
            user=self.area_admin_user,
            cities=['Pune'],
            states=[],
        )
        self.owner_pune = UserModel.objects.create_user(
            username='slot_owner_pune',
            email='slot_owner_pune@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Pune Owner',
        )
        self.owner_chennai = UserModel.objects.create_user(
            username='slot_owner_chennai',
            email='slot_owner_chennai@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Chennai Owner',
        )
        self.restaurant_pune = Restaurant.objects.create(
            owner=self.owner_pune,
            name='Pune Bistro',
            slug='pune-bistro',
            city='Pune',
            state='Maharashtra',
            approval_status='approved',
            is_active=True,
        )
        self.restaurant_chennai = Restaurant.objects.create(
            owner=self.owner_chennai,
            name='Chennai Kitchen',
            slug='chennai-kitchen',
            city='Chennai',
            state='Tamil Nadu',
            approval_status='approved',
            is_active=True,
        )
        self.branch_pune = Branch.objects.create(
            restaurant=self.restaurant_pune,
            name='Pune Main',
            branch_code='pune-bistro-main',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        self.branch_chennai = Branch.objects.create(
            restaurant=self.restaurant_chennai,
            name='Chennai Main',
            branch_code='chennai-kitchen-main',
            city='Chennai',
            is_active=True,
            is_primary=True,
        )
        self.slot_pune = TimeSlot.objects.create(
            branch=self.branch_pune,
            day_of_week=1,
            start_time=datetime.time(18, 0),
            end_time=datetime.time(22, 0),
        )
        self.slot_chennai = TimeSlot.objects.create(
            branch=self.branch_chennai,
            day_of_week=2,
            start_time=datetime.time(12, 0),
            end_time=datetime.time(15, 0),
        )

    def _client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(user).access_token}')
        return client

    def _slots_url(self, restaurant, branch):
        return f'/api/restaurants/my/{restaurant.id}/branches/{branch.id}/time-slots/'

    def _slot_detail_url(self, restaurant, branch, slot):
        return f'{self._slots_url(restaurant, branch)}{slot.id}/'

    def test_super_admin_can_list_pune_and_chennai_time_slots(self):
        client = self._client_for(self.super_admin)
        pune = client.get(self._slots_url(self.restaurant_pune, self.branch_pune))
        chennai = client.get(self._slots_url(self.restaurant_chennai, self.branch_chennai))
        self.assertEqual(pune.status_code, status.HTTP_200_OK)
        self.assertEqual(chennai.status_code, status.HTTP_200_OK)
        self.assertTrue(pune.data['success'])
        self.assertTrue(chennai.data['success'])

    def test_area_admin_can_list_in_area_branch_time_slots(self):
        response = self._client_for(self.area_admin_user).get(
            self._slots_url(self.restaurant_pune, self.branch_pune)
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        ids = [row['id'] for row in response.data['data']]
        self.assertIn(self.slot_pune.id, ids)

    def test_area_admin_gets_404_for_out_of_area_branch_time_slots(self):
        response = self._client_for(self.area_admin_user).get(
            self._slots_url(self.restaurant_chennai, self.branch_chennai)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_area_admin_cannot_create_time_slot_out_of_area(self):
        response = self._client_for(self.area_admin_user).post(
            self._slots_url(self.restaurant_chennai, self.branch_chennai),
            {
                'day_of_week': 4,
                'start_time': '10:00:00',
                'end_time': '14:00:00',
                'slot_duration_minutes': 60,
                'max_capacity': 10,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_area_admin_can_create_time_slot_in_area(self):
        response = self._client_for(self.area_admin_user).post(
            self._slots_url(self.restaurant_pune, self.branch_pune),
            {
                'day_of_week': 4,
                'start_time': '10:00:00',
                'end_time': '14:00:00',
                'slot_duration_minutes': 60,
                'max_capacity': 10,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])

    def test_area_admin_cannot_patch_out_of_area_time_slot(self):
        response = self._client_for(self.area_admin_user).patch(
            self._slot_detail_url(self.restaurant_chennai, self.branch_chennai, self.slot_chennai),
            {'is_active': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_branch_owner_can_manage_own_branch_regardless_of_area(self):
        client = self._client_for(self.owner_chennai)
        listing = client.get(self._slots_url(self.restaurant_chennai, self.branch_chennai))
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertIn(self.slot_chennai.id, [row['id'] for row in listing.data['data']])

        patch = client.patch(
            self._slot_detail_url(self.restaurant_chennai, self.branch_chennai, self.slot_chennai),
            {'is_active': False},
            format='json',
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK)
        self.assertFalse(patch.data['data']['is_active'])
