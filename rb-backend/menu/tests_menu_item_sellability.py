"""Defense-in-depth sellability for standard items with base_price=0 and no variants."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from menu.models import MenuCategory, MenuComboComponent, MenuItem, MenuItemVariant
from menu.sellability import UNPRICED_STANDARD_ITEM_MESSAGE
from rb.customer_serializers import AddToCartSerializer
from rb.models import Branch, Restaurant, User
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class MenuItemSellabilityTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='sellability-owner',
            email='sellability-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='sellability-customer',
            email='sellability-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Sellability Place',
            owner=self.owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='sell-main',
            is_active=True,
            accepts_takeaway=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.branch,
            name='Pizza',
            slug='pizza',
        )
        self.burger = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Burger',
            base_price=Decimal('120.00'),
            is_active=True,
            is_available=True,
        )
        self.fries = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Fries',
            base_price=Decimal('60.00'),
            is_active=True,
            is_available=True,
        )
        self.owner_client = APIClient()
        self.owner_client.force_authenticate(user=self.owner)
        self.public_client = APIClient()

    def _create_unpriced_standard_item_via_api(self):
        payload = {
            'category': self.category.id,
            'name': 'Margherita',
            'description': '',
            'image': '',
            'food_type': 'veg',
            'item_type': 'standard',
            'discount_percent': '0',
            'is_available': True,
            'is_featured': False,
        }
        response = self.owner_client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            payload,
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return MenuItem.objects.get(pk=response.data['data']['id'])

    def _public_menu_item_names(self):
        response = self.public_client.get(f'/api/public/branches/{self.branch.id}/menu/')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        names = []
        for category in response.data:
            names.extend(item['name'] for item in category['items'])
        return names

    def test_api_created_item_without_base_price_excluded_from_public_menu(self):
        item = self._create_unpriced_standard_item_via_api()
        self.assertEqual(item.base_price, Decimal('0'))
        self.assertFalse(item.variants.exists())

        self.assertNotIn('Margherita', self._public_menu_item_names())

    def test_cart_rejects_unpriced_standard_item(self):
        item = self._create_unpriced_standard_item_via_api()

        serializer = AddToCartSerializer(
            data={
                'branch_id': self.branch.id,
                'menu_item_id': item.id,
                'quantity': 1,
                'service_type': 'takeaway',
            }
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('menu_item_id', serializer.errors)
        self.assertEqual(serializer.errors['menu_item_id'][0], UNPRICED_STANDARD_ITEM_MESSAGE)

    def test_item_becomes_sellable_after_variant_added(self):
        item = self._create_unpriced_standard_item_via_api()

        serializer = AddToCartSerializer(
            data={
                'branch_id': self.branch.id,
                'menu_item_id': item.id,
                'quantity': 1,
                'service_type': 'takeaway',
            }
        )
        self.assertFalse(serializer.is_valid())

        variant_response = self.owner_client.post(
            f'/api/menu/items/{item.id}/variants/',
            {'name': 'Regular', 'price': '199.00', 'is_default': True},
            format='json',
        )
        self.assertEqual(variant_response.status_code, status.HTTP_201_CREATED, variant_response.data)
        self.assertTrue(
            MenuItemVariant.objects.filter(item=item, name='Regular', price=Decimal('199.00')).exists()
        )

        self.assertIn('Margherita', self._public_menu_item_names())

        serializer = AddToCartSerializer(
            data={
                'branch_id': self.branch.id,
                'menu_item_id': item.id,
                'variant_id': variant_response.data['data']['id'],
                'quantity': 1,
                'service_type': 'takeaway',
            }
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_reconcile_disables_item_when_last_variant_removed(self):
        item = self._create_unpriced_standard_item_via_api()
        variant_response = self.owner_client.post(
            f'/api/menu/items/{item.id}/variants/',
            {'name': 'Regular', 'price': '199.00', 'is_default': True},
            format='json',
        )
        self.assertEqual(variant_response.status_code, status.HTTP_201_CREATED, variant_response.data)
        variant_id = variant_response.data['data']['id']

        delete_response = self.owner_client.delete(f'/api/menu/items/{item.id}/variants/{variant_id}/')
        self.assertEqual(delete_response.status_code, status.HTTP_200_OK, delete_response.data)

        item.refresh_from_db()
        self.assertFalse(item.is_available)

    def test_combo_with_zero_base_price_remains_sellable(self):
        combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Combo Meal',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            is_active=True,
            is_available=True,
        )
        MenuComboComponent.objects.create(
            combo_item=combo,
            component_item=self.burger,
            quantity=1,
            sort_order=0,
        )
        MenuComboComponent.objects.create(
            combo_item=combo,
            component_item=self.fries,
            quantity=1,
            sort_order=1,
        )

        self.assertIn('Combo Meal', self._public_menu_item_names())

        serializer = AddToCartSerializer(
            data={
                'branch_id': self.branch.id,
                'menu_item_id': combo.id,
                'quantity': 1,
                'service_type': 'takeaway',
            }
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
