"""Menu item create validation — base_price with variants and error formatting."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from menu.models import MenuCategory, MenuItem, MenuItemVariant
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class MenuItemCreateValidationTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='menu-create-owner',
            email='menu-create-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Create Test Place',
            owner=self.owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='create-main',
            is_active=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.branch,
            name='Pizza',
            slug='pizza',
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.owner)

    def _create_payload(self, **overrides):
        payload = {
            'category': self.category.id,
            'name': 'Margherita',
            'description': '',
            'image': '',
            'food_type': 'veg',
            'item_type': 'standard',
            'base_price': '0',
            'discount_percent': '0',
            'is_available': True,
            'is_featured': False,
        }
        payload.update(overrides)
        return payload

    def test_create_allows_zero_base_price_for_variant_priced_items(self):
        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            self._create_payload(),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        item_id = response.data['data']['id']
        item = MenuItem.objects.get(pk=item_id)
        self.assertEqual(item.base_price, Decimal('0'))

        variant_response = self.client.post(
            f'/api/menu/items/{item_id}/variants/',
            {'name': 'Regular', 'price': '199.00', 'is_default': True},
            format='json',
        )
        self.assertEqual(variant_response.status_code, status.HTTP_201_CREATED, variant_response.data)
        self.assertTrue(
            MenuItemVariant.objects.filter(item=item, name='Regular', price=Decimal('199.00')).exists()
        )

    def test_create_with_empty_base_price_string_returns_field_specific_error(self):
        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            self._create_payload(base_price=''),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('base_price', response.data['error'])

    def test_create_without_base_price_key_defaults_to_zero(self):
        payload = self._create_payload()
        del payload['base_price']
        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            payload,
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        item = MenuItem.objects.get(pk=response.data['data']['id'])
        self.assertEqual(item.base_price, Decimal('0'))

    def test_update_accepts_relative_media_path_for_image(self):
        item = MenuItem.objects.create(
            branch=self.branch,
            category=self.category,
            name='Margherita',
            slug='margherita',
            base_price=Decimal('199.00'),
            image='/media/menu/branches/1/items/margherita.jpg',
        )
        response = self.client.patch(
            f'/api/menu/branches/{self.branch.id}/items/{item.id}/',
            {
                'name': 'Margherita',
                'category': self.category.id,
                'image': '/media/menu/branches/1/items/margherita.jpg',
                'food_type': 'veg',
                'item_type': 'standard',
                'base_price': '199.00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        item.refresh_from_db()
        self.assertEqual(item.image, '/media/menu/branches/1/items/margherita.jpg')
