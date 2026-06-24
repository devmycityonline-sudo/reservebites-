from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, RestaurantStaff, User

UserModel = get_user_model()


class StaffManagementTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='staff-owner',
            email='staff-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Staff Owner',
        )
        self.other_owner = UserModel.objects.create_user(
            username='other-owner',
            email='other-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Staff Test Place',
            slug='staff-test-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='staff-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
        )
        owner_token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        self.base_url = f'/api/restaurants/my/{self.restaurant.id}/staff/'

    def test_owner_creates_staff_member(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'floor_staff',
                'password': 'password123',
                'name': 'Floor Staff',
                'branch_id': self.branch.id,
                'permissions': {'takeaway': True, 'kds': True},
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['username'], 'floor_staff')
        self.assertTrue(
            RestaurantStaff.objects.filter(restaurant=self.restaurant, user__username='floor_staff').exists()
        )

    def test_non_owner_cannot_list_staff(self):
        other_token = RefreshToken.for_user(self.other_owner)
        other_client = APIClient()
        other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = other_client.get(self.base_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_takeaway_permission_denied_queue(self):
        staff_user = UserModel.objects.create_user(
            username='no_takeaway_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Takeaway',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_token = RefreshToken.for_user(staff_user)
        staff_client = APIClient()
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway/queue/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_login_returns_permissions(self):
        staff_user = UserModel.objects.create_user(
            username='login_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Login Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'takeaway': True, 'menu': True},
            is_active=True,
        )
        response = self.client.post(
            '/api/auth/login/staff/',
            {
                'username': 'login_staff',
                'password': 'password123',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        payload = response.data['data']
        self.assertEqual(payload['role'], 'staff')
        self.assertEqual(payload['username'], 'login_staff')
        self.assertEqual(payload['name'], 'Login Staff')
        self.assertEqual(payload['user_id'], staff_user.id)
        self.assertTrue(payload['permissions']['takeaway'])
        self.assertEqual(payload['restaurant_name'], self.restaurant.name)
        self.assertEqual(payload['restaurant_slug'], self.restaurant.slug)
        self.assertEqual(payload['branch_code'], self.branch.branch_code)

    def test_staff_login_info_public(self):
        response = self.client.get(
            f'/api/auth/staff-login-info/{self.restaurant.slug}/{self.branch.branch_code}/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['restaurant_name'], self.restaurant.name)

    def test_staff_login_info_not_found(self):
        response = self.client.get('/api/auth/staff-login-info/fake-restaurant/fake-branch/')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_owner_can_reactivate_staff_member(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'reactivate_staff',
                'password': 'password123',
                'name': 'Reactivate Staff',
                'branch_id': self.branch.id,
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        staff_id = create_response.data['data']['id']

        deactivate_response = self.client.delete(f'{self.base_url}{staff_id}/')
        self.assertEqual(deactivate_response.status_code, status.HTTP_200_OK)

        staff = RestaurantStaff.objects.get(pk=staff_id)
        self.assertFalse(staff.is_active)
        self.assertFalse(staff.user.is_active)

        reactivate_response = self.client.patch(
            f'{self.base_url}{staff_id}/',
            {'is_active': True},
            format='json',
        )
        self.assertEqual(reactivate_response.status_code, status.HTTP_200_OK)
        self.assertTrue(reactivate_response.data['data']['is_active'])

        staff.refresh_from_db()
        staff.user.refresh_from_db()
        self.assertTrue(staff.is_active)
        self.assertTrue(staff.user.is_active)

        login_response = self.client.post(
            '/api/auth/login/staff/',
            {
                'username': 'reactivate_staff',
                'password': 'password123',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)

    def test_owner_can_update_staff_member(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'edit_staff',
                'password': 'password123',
                'name': 'Edit Staff',
                'branch_id': self.branch.id,
                'permissions': {'takeaway': True, 'kds': True},
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        staff_id = create_response.data['data']['id']

        update_response = self.client.patch(
            f'{self.base_url}{staff_id}/',
            {
                'name': 'Updated Staff Name',
                'permissions': {'menu': True, 'tables': True},
                'branch_id': None,
            },
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data['data']['name'], 'Updated Staff Name')
        self.assertTrue(update_response.data['data']['permissions']['menu'])
        self.assertIsNone(update_response.data['data']['branch'])
