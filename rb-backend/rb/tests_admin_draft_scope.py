from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, RestaurantDraft, User

UserModel = get_user_model()


class AdminIncompleteDraftScopeTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='draft_scope_super',
            email='draft_scope_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Super Admin',
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='draft_scope_area',
            email='draft_scope_area@test.com',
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
            username='draft_owner_pune',
            email='draft_owner_pune@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Pune Owner',
        )
        self.owner_mumbai = UserModel.objects.create_user(
            username='draft_owner_mumbai',
            email='draft_owner_mumbai@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Mumbai Owner',
        )
        self.draft_pune = RestaurantDraft.objects.create(
            owner=self.owner_pune,
            restaurant_name='Pune Draft Kitchen',
            data={'city': 'Pune', 'state': 'Maharashtra'},
        )
        self.draft_mumbai = RestaurantDraft.objects.create(
            owner=self.owner_mumbai,
            restaurant_name='Mumbai Draft Kitchen',
            data={'city': 'Mumbai', 'state': 'Maharashtra'},
        )
        self.draft_chennai = RestaurantDraft.objects.create(
            owner=self.owner_mumbai,
            restaurant_name='Chennai Draft Kitchen',
            data={'city': 'Chennai', 'state': 'Tamil Nadu'},
        )

        self.list_url = '/api/admin/restaurants/incomplete-drafts/'

    def _client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(user).access_token}')
        return client

    def test_super_admin_sees_all_incomplete_drafts(self):
        response = self._client_for(self.super_admin).get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['data']]
        self.assertIn(self.draft_pune.id, ids)
        self.assertIn(self.draft_mumbai.id, ids)

    def test_area_admin_sees_only_drafts_in_assigned_area(self):
        response = self._client_for(self.area_admin_user).get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['data']]
        self.assertIn(self.draft_pune.id, ids)
        self.assertNotIn(self.draft_mumbai.id, ids)
        self.assertNotIn(self.draft_chennai.id, ids)

    def test_area_admin_cannot_fetch_out_of_area_draft_detail(self):
        response = self._client_for(self.area_admin_user).get(
            f'{self.list_url}{self.draft_chennai.id}/'
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_area_admin_can_fetch_in_area_draft_detail(self):
        response = self._client_for(self.area_admin_user).get(
            f'{self.list_url}{self.draft_pune.id}/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['restaurant_name'], 'Pune Draft Kitchen')

    def test_super_admin_can_fetch_any_draft_detail(self):
        response = self._client_for(self.super_admin).get(
            f'{self.list_url}{self.draft_mumbai.id}/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['restaurant_name'], 'Mumbai Draft Kitchen')
