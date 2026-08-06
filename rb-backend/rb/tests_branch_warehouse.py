from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from inventory.models import BranchStock, InventoryItem
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class WarehouseBranchTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='warehouse-owner',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Warehouse Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Warehouse Test Place',
            slug='warehouse-test-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.store_branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='store-branch',
            name='Store Branch',
            city='Bengaluru',
            is_active=True,
            is_primary=True,
        )
        self.warehouse_branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='central-warehouse',
            name='Central Warehouse',
            city='Bengaluru',
            is_active=True,
            is_warehouse=True,
        )
        owner_token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')

    def test_owner_can_create_and_update_warehouse_branch(self):
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/',
            {
                'name': 'Second Warehouse',
                'locality': 'Peenya',
                'city': 'Bengaluru',
                'is_active': True,
                'is_warehouse': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['data']['is_warehouse'])

        patch = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.warehouse_branch.id}/',
            {'name': 'Updated Warehouse'},
            format='json',
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK)
        self.assertTrue(patch.data['data']['is_warehouse'])

    def test_public_branch_queryset_excludes_warehouse(self):
        from public_api.services import public_branch_queryset

        ids = set(public_branch_queryset().values_list('id', flat=True))
        self.assertIn(self.store_branch.id, ids)
        self.assertNotIn(self.warehouse_branch.id, ids)

    def test_pos_order_rejects_warehouse_branch(self):
        response = self.client.post(
            '/api/orders/pos/',
            {
                'branch_id': self.warehouse_branch.id,
                'service_type': 'takeaway',
                'items': [],
                'idempotency_key': 'warehouse-pos-1',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_warehouse_branch_gets_branch_stock_rows(self):
        item = InventoryItem.objects.create(
            restaurant=self.restaurant,
            name='Flour',
            unit='kg',
            reorder_qty=5,
        )
        stock_branch_ids = set(
            BranchStock.objects.filter(inventory_item=item).values_list('branch_id', flat=True)
        )
        self.assertIn(self.store_branch.id, stock_branch_ids)
        self.assertIn(self.warehouse_branch.id, stock_branch_ids)

    def test_branch_update_rejects_close_before_open(self):
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.store_branch.id}/',
            {
                'operating_hours': {
                    'monday': {
                        'is_open': True,
                        'open': '23:30',
                        'close': '23:00',
                    },
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        body = str(response.data).lower()
        self.assertTrue(
            'operating_hours' in body or 'closing time' in body or 'close' in body,
            msg=f'Expected hours validation error, got: {response.data}',
        )

    def test_cannot_set_warehouse_as_primary(self):
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.warehouse_branch.id}/set_primary/',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
