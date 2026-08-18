"""Menu-assignable tax category filtering (food/beverage only)."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from rb.models import FoodCategory, FoodItem, CatalogRestaurant
from rb.tax_models import TaxCategory

User = get_user_model()


class TaxCategoryAssignableTests(APITestCase):
    def setUp(self):
        self.super_admin = User.objects.create_user(
            username='tax-super@example.com',
            email='tax-super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.food_tax = TaxCategory.objects.create(
            name='Test Food 5%',
            applies_to=TaxCategory.AppliesTo.FOOD,
            is_active=True,
        )
        self.beverage_tax = TaxCategory.objects.create(
            name='Test Beverage 18%',
            applies_to=TaxCategory.AppliesTo.BEVERAGE,
            is_active=True,
        )
        self.delivery_tax = TaxCategory.objects.create(
            name='Test Delivery Fee',
            applies_to=TaxCategory.AppliesTo.DELIVERY,
            is_active=True,
            is_system=True,
        )
        self.client.force_authenticate(user=self.super_admin)

    def test_list_without_filter_returns_all_categories(self):
        response = self.client.get('/api/admin/tax-categories/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = {row['name'] for row in response.data['data']}
        self.assertIn(self.food_tax.name, names)
        self.assertIn(self.delivery_tax.name, names)

    def test_list_assignable_menu_excludes_fee_categories(self):
        response = self.client.get('/api/admin/tax-categories/', {'assignable': 'menu'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = {row['name'] for row in response.data['data']}
        self.assertIn(self.food_tax.name, names)
        self.assertIn(self.beverage_tax.name, names)
        self.assertNotIn(self.delivery_tax.name, names)

    def test_food_category_rejects_fee_tax_via_api(self):
        response = self.client.post(
            '/api/categories/',
            {'name': 'Snacks', 'default_tax_category': self.delivery_tax.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('beverage', str(response.data).lower())

    def test_food_item_rejects_fee_tax_via_api(self):
        restaurant = CatalogRestaurant.objects.create(name='Cafe', location='City', rating=4.0)
        response = self.client.post(
            '/api/food-items/',
            {
                'name': 'Chips',
                'price': '50.00',
                'restaurantId': restaurant.id,
                'category': 'Snacks',
                'tax_category': self.delivery_tax.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('beverage', str(response.data).lower())

    def test_food_category_accepts_food_tax_via_api(self):
        response = self.client.post(
            '/api/categories/',
            {'name': 'Main Course', 'default_tax_category': self.food_tax.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        category = FoodCategory.objects.get(name='Main Course')
        self.assertEqual(category.default_tax_category_id, self.food_tax.id)

    def test_food_category_tax_mapping_rejects_fee_tax(self):
        category = FoodCategory.objects.create(name='Desserts')
        response = self.client.patch(
            f'/api/admin/food-category-tax-mappings/{category.id}/',
            {'default_tax_category_id': self.delivery_tax.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_platform_default_rejects_fee_tax(self):
        response = self.client.patch(
            '/api/admin/platform-tax-default/',
            {'default_tax_category_id': self.delivery_tax.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
