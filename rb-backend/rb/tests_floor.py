from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Floor, Restaurant, Table, User

UserModel = get_user_model()


class FloorManagementTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='floor_owner',
            email='floor@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Floor Restaurant',
            slug='floor-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='floor-branch',
            name='Main',
            is_active=True,
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/floors/'
        )

    def test_create_and_list_floors(self):
        response = self.client.post(self.base_url, {'name': 'Ground'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        list_response = self.client.get(self.base_url)
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data['data']), 1)

    def test_reorder_floors(self):
        f1 = Floor.objects.create(branch=self.branch, name='A', display_order=0)
        f2 = Floor.objects.create(branch=self.branch, name='B', display_order=1)
        response = self.client.post(
            f'{self.base_url}reorder/',
            {'floors': [{'id': f2.id, 'display_order': 0}, {'id': f1.id, 'display_order': 1}]},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        f1.refresh_from_db()
        f2.refresh_from_db()
        self.assertEqual(f2.display_order, 0)
        self.assertEqual(f1.display_order, 1)


class TableEnhancementTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='enh_owner',
            email='enh@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Enh Restaurant',
            slug='enh-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='enh-branch',
            name='Main',
            is_active=True,
        )
        self.floor = Floor.objects.create(branch=self.branch, name='Ground', display_order=0)
        self.client = APIClient()
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.tables_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )

    def test_reserved_to_available_transition(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='R1',
            capacity=4,
            status=Table.Status.RESERVED,
        )
        url = f'{self.tables_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.AVAILABLE, 'version': table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_available_for_filter(self):
        Table.objects.create(
            branch=self.branch,
            table_number='A1',
            capacity=6,
            min_capacity=2,
            status=Table.Status.AVAILABLE,
        )
        Table.objects.create(
            branch=self.branch,
            table_number='A2',
            capacity=2,
            min_capacity=2,
            status=Table.Status.AVAILABLE,
        )
        response = self.client.get(f'{self.tables_url}?available_for=4')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        numbers = [row['table_number'] for row in response.data['data']]
        self.assertEqual(numbers, ['A1'])

    def test_available_for_includes_merged_group_capacity(self):
        import uuid

        group_id = uuid.uuid4()
        Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='G1',
            capacity=4,
            min_capacity=1,
            status=Table.Status.OCCUPIED,
            merge_group_id=group_id,
            is_merge_primary=True,
        )
        Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='G2',
            capacity=4,
            min_capacity=1,
            status=Table.Status.OCCUPIED,
            merge_group_id=group_id,
        )
        response = self.client.get(f'{self.tables_url}?available_for=7')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data'], [])

    def test_merge_keeps_status_until_assigned(self):
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='O1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='O2',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        response = self.client.post(
            f'{self.tables_url}merge/',
            {'table_ids': [t1.id, t2.id], 'primary_table_id': t1.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        t1.refresh_from_db()
        t2.refresh_from_db()
        self.assertEqual(t1.status, Table.Status.AVAILABLE)
        self.assertEqual(t2.status, Table.Status.AVAILABLE)
        self.assertIsNotNone(t1.merge_group_id)
        self.assertEqual(t1.merge_group_id, t2.merge_group_id)

    def test_merge_preserves_reserved_when_member_reserved(self):
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='R1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='R2',
            capacity=4,
            status=Table.Status.RESERVED,
        )
        response = self.client.post(
            f'{self.tables_url}merge/',
            {'table_ids': [t1.id, t2.id], 'primary_table_id': t1.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        t1.refresh_from_db()
        t2.refresh_from_db()
        self.assertEqual(t1.status, Table.Status.RESERVED)
        self.assertEqual(t2.status, Table.Status.RESERVED)

    def test_cannot_merge_inactive_table(self):
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='I1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='I2',
            capacity=4,
            status=Table.Status.INACTIVE,
        )
        response = self.client.post(
            f'{self.tables_url}merge/',
            {'table_ids': [t1.id, t2.id], 'primary_table_id': t1.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('cannot be merged', response.data['message'].lower())

    def test_status_change_applies_to_whole_merge_group(self):
        import uuid

        group_id = uuid.uuid4()
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='S1',
            capacity=4,
            status=Table.Status.AVAILABLE,
            merge_group_id=group_id,
            is_merge_primary=True,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='S2',
            capacity=4,
            status=Table.Status.AVAILABLE,
            merge_group_id=group_id,
        )
        response = self.client.patch(
            f'{self.tables_url}{t1.id}/status/',
            {'status': Table.Status.OCCUPIED, 'version': t1.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        t1.refresh_from_db()
        t2.refresh_from_db()
        self.assertEqual(t1.status, Table.Status.OCCUPIED)
        self.assertEqual(t2.status, Table.Status.OCCUPIED)

    def test_public_table_resolve(self):
        table = Table.objects.create(branch=self.branch, table_number='Q1', capacity=4)
        response = self.client.get(f'/api/table/{table.qr_token}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['table_number'], 'Q1')

    def test_merge_and_split_tables(self):
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='M1',
            capacity=4,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='M2',
            capacity=4,
        )
        merge_response = self.client.post(
            f'{self.tables_url}merge/',
            {'table_ids': [t1.id, t2.id], 'primary_table_id': t1.id},
            format='json',
        )
        self.assertEqual(merge_response.status_code, status.HTTP_200_OK)
        t1.refresh_from_db()
        t2.refresh_from_db()
        self.assertIsNotNone(t1.merge_group_id)
        self.assertEqual(t1.status, Table.Status.AVAILABLE)
        self.assertEqual(t2.status, Table.Status.AVAILABLE)
        split_response = self.client.post(f'{self.tables_url}{t1.id}/split/')
        self.assertEqual(split_response.status_code, status.HTTP_200_OK)
        t1.refresh_from_db()
        t2.refresh_from_db()
        self.assertIsNone(t1.merge_group_id)
        self.assertEqual(t1.status, Table.Status.CLEANING)
        self.assertEqual(t2.status, Table.Status.CLEANING)

    def test_cannot_merge_tables_on_different_floors(self):
        floor_two = Floor.objects.create(branch=self.branch, name='Second', display_order=1)
        t1 = Table.objects.create(
            branch=self.branch,
            floor=self.floor,
            table_number='F1',
            capacity=4,
        )
        t2 = Table.objects.create(
            branch=self.branch,
            floor=floor_two,
            table_number='F2',
            capacity=4,
        )
        response = self.client.post(
            f'{self.tables_url}merge/',
            {'table_ids': [t1.id, t2.id], 'primary_table_id': t1.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
