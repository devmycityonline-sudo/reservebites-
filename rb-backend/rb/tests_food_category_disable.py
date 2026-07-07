from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory
from rb.models import Branch, FoodCategory, Restaurant

User = get_user_model()


class FoodCategoryDisableTests(APITestCase):
    def setUp(self):
        self.super_admin = User.objects.create_user(
            username='super@example.com',
            email='super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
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
        self.food_category = FoodCategory.objects.create(name='Pizza')
        self.menu_category = MenuCategory.objects.create(
            branch=self.branch,
            food_category=self.food_category,
            name='Pizza',
            slug='pizza',
            is_active=True,
        )

    def test_public_list_hides_disabled_platform_categories(self):
        self.food_category.is_disabled = True
        self.food_category.save(update_fields=['is_disabled'])

        response = self.client.get('/api/categories/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row['name'] for row in response.data]
        self.assertNotIn('Pizza', names)

    def test_super_admin_list_includes_disabled_platform_categories(self):
        self.food_category.is_disabled = True
        self.food_category.save(update_fields=['is_disabled'])
        self.client.force_authenticate(user=self.super_admin)

        response = self.client.get('/api/categories/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        row = next(item for item in response.data if item['id'] == self.food_category.id)
        self.assertTrue(row['is_disabled'])

    def test_super_admin_can_disable_category(self):
        self.client.force_authenticate(user=self.super_admin)

        response = self.client.put(
            f'/api/categories/{self.food_category.id}/',
            {'name': 'Pizza', 'is_disabled': True},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.food_category.refresh_from_db()
        self.assertTrue(self.food_category.is_disabled)

    def test_super_admin_cannot_create_duplicate_category_name(self):
        FoodCategory.objects.create(name='Burger')
        self.client.force_authenticate(user=self.super_admin)

        response = self.client.post(
            '/api/categories/',
            {'name': 'burger'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already exists', str(response.data).lower())

    def test_owner_cannot_enable_disabled_platform_category(self):
        self.food_category.is_disabled = True
        self.food_category.save(update_fields=['is_disabled'])
        self.client.force_authenticate(user=self.owner)

        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/categories/toggle/',
            {'food_category_id': self.food_category.id, 'enabled': True},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
