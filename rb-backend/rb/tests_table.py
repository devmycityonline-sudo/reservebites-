from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, Table, User

UserModel = get_user_model()


class TableManagementTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner1',
            email='owner1@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = UserModel.objects.create_user(
            username='owner2',
            email='owner2@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Test Restaurant',
            slug='test-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='test-branch',
            name='Main Branch',
            is_active=True,
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )

    def test_create_table_as_owner_succeeds(self):
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 4, 'zone': 'Indoor'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['table_number'], 'T1')
        self.assertEqual(Table.objects.count(), 1)

    def test_non_owner_gets_403(self):
        other_token = RefreshToken.for_user(self.other_owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = self.client.post(
            self.base_url,
            {'table_number': 'T2', 'capacity': 4},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_duplicate_table_number_returns_400(self):
        Table.objects.create(branch=self.branch, table_number='T1', capacity=4)
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 2},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('table_number', response.data.get('errors', {}))

    def test_create_reactivates_soft_deleted_table(self):
        Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=2,
            is_active=False,
        )
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 6, 'zone': 'Patio'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Table.objects.filter(branch=self.branch).count(), 1)
        table = Table.objects.get(branch=self.branch, table_number='T1')
        self.assertTrue(table.is_active)
        self.assertEqual(table.capacity, 6)
        self.assertEqual(table.zone, 'Patio')

    def test_list_excludes_soft_deleted_tables(self):
        Table.objects.create(branch=self.branch, table_number='T1', capacity=4, is_active=False)
        response = self.client.get(self.base_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data'], [])

    def test_invalid_status_transition_returns_400(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T3',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.OCCUPIED, 'version': table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_stale_version_on_status_update_returns_409(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T4',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.RESERVED, 'version': table.version + 1},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_capacity_zero_returns_400(self):
        response = self.client.post(
            self.base_url,
            {'table_number': 'T5', 'capacity': 0},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('capacity', response.data.get('errors', {}))

    def test_valid_status_transition_succeeds(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T6',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.RESERVED, 'version': table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        table.refresh_from_db()
        self.assertEqual(table.status, Table.Status.RESERVED)
        self.assertEqual(table.version, 1)
