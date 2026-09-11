from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory
from rb.models import Branch, FoodCategory, Restaurant

User = get_user_model()


class PlatformCategoryDefaultEnableTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner@example.com',
            email='owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Place',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='main-branch',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
        )
        self.beverages = FoodCategory.objects.create(name='Beverages')
        self.biryani = FoodCategory.objects.create(name='Biryani')
        FoodCategory.objects.create(name='Disabled Only', is_disabled=True)

    def test_list_categories_seeds_enabled_platform_categories(self):
        self.client.force_authenticate(user=self.owner)

        response = self.client.get(f'/api/menu/branches/{self.branch.id}/categories/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = response.data['data']
        names = {row['name'] for row in rows}
        self.assertIn('Beverages', names)
        self.assertIn('Biryani', names)
        self.assertNotIn('Disabled Only', names)

        beverages = next(row for row in rows if row['name'] == 'Beverages')
        biryani = next(row for row in rows if row['name'] == 'Biryani')
        self.assertTrue(beverages['is_active'])
        self.assertTrue(biryani['is_active'])
        self.assertEqual(
            MenuCategory.objects.filter(branch=self.branch, food_category__isnull=False).count(),
            2,
        )

    def test_list_categories_does_not_reenable_owner_disabled_category(self):
        MenuCategory.objects.create(
            branch=self.branch,
            food_category=self.beverages,
            name='Beverages',
            is_active=False,
        )
        self.client.force_authenticate(user=self.owner)

        response = self.client.get(f'/api/menu/branches/{self.branch.id}/categories/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = response.data['data']
        beverages = next(row for row in rows if row['name'] == 'Beverages')
        self.assertFalse(beverages['is_active'])
        biryani = next(row for row in rows if row['name'] == 'Biryani')
        self.assertTrue(biryani['is_active'])
