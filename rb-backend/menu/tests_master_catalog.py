from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MasterFoodItem, MenuItem
from rb.models import FoodCategory, User


class MasterCatalogTests(APITestCase):
    def setUp(self):
        self.super_admin = User.objects.create_superuser(
            username='admin_master_catalog',
            email='admin_master@example.com',
            password='Password123!',
            role=User.Role.SUPER_ADMIN,
        )
        self.owner_user = User.objects.create_user(
            username='owner_master_catalog',
            email='owner_master@example.com',
            password='Password123!',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.category = FoodCategory.objects.create(name='Pizza')
        self.item1 = MasterFoodItem.objects.create(
            name='Margherita Pizza',
            food_type=MenuItem.FoodType.VEG,
            image_url='https://example.com/margherita.jpg',
            category=self.category,
            tags=['cheese', 'italian', 'pizza'],
            is_active=True,
        )
        self.item2 = MasterFoodItem.objects.create(
            name='Chicken Pepperoni Pizza',
            food_type=MenuItem.FoodType.NON_VEG,
            image_url='https://example.com/pepperoni.jpg',
            category=self.category,
            tags=['chicken', 'pepperoni', 'pizza'],
            is_active=True,
        )
        self.inactive_item = MasterFoodItem.objects.create(
            name='Hidden Pasta',
            food_type=MenuItem.FoodType.VEG,
            image_url='https://example.com/pasta.jpg',
            is_active=False,
        )

    def test_search_master_food_items(self):
        # Public / owner search for "margherita"
        res = self.client.get('/api/menu/master-items/', {'q': 'margherita'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]['name'], 'Margherita Pizza')
        self.assertEqual(res.data[0]['image'], 'https://example.com/margherita.jpg')

        # Search for "pizza" returns both active pizzas but not inactive
        res = self.client.get('/api/menu/master-items/', {'q': 'pizza'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 2)

        # Inactive item not returned
        res = self.client.get('/api/menu/master-items/', {'q': 'pasta'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 0)

    def test_superadmin_create_master_food_item(self):
        self.client.force_authenticate(user=self.super_admin)
        payload = {
            'name': 'Cold Coffee Frappe',
            'food_type': 'veg',
            'image_url': 'https://example.com/coffee.jpg',
            'tags': ['coffee', 'beverage'],
            'description': 'Rich blended cold coffee with vanilla ice cream.',
        }
        res = self.client.post('/api/menu/admin/master-items/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], 'Cold Coffee Frappe')
        self.assertTrue(MasterFoodItem.objects.filter(name='Cold Coffee Frappe').exists())

    def test_superadmin_update_master_food_item(self):
        self.client.force_authenticate(user=self.super_admin)
        res = self.client.put(
            f'/api/menu/admin/master-items/{self.item1.id}/',
            {'name': 'Margherita Pizza Supreme', 'food_type': 'veg'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.item1.refresh_from_db()
        self.assertEqual(self.item1.name, 'Margherita Pizza Supreme')

    def test_superadmin_delete_master_food_item(self):
        self.client.force_authenticate(user=self.super_admin)
        res = self.client.delete(f'/api/menu/admin/master-items/{self.item1.id}/')
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(MasterFoodItem.objects.filter(pk=self.item1.id).exists())

    def test_superadmin_create_with_json_photos_and_relative_urls(self):
        self.client.force_authenticate(user=self.super_admin)
        # Test creating with stringified photos list and relative URL
        payload = {
            'name': 'Bhindi Masala',
            'food_type': 'veg',
            'image_url': '/media/master_food_items/bhindi_1.jpg',
            'photos': '["/media/master_food_items/bhindi_1.jpg", "/media/master_food_items/bhindi_2.jpg"]',
            'tags': 'bhindi, okra, kathiyawadi',
            'description': 'Fresh okra cooked with Indian spices.',
        }
        res = self.client.post('/api/menu/admin/master-items/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], 'Bhindi Masala')
        self.assertEqual(len(res.data['photos']), 2)

    def test_non_superadmin_forbidden(self):
        self.client.force_authenticate(user=self.owner_user)
        res = self.client.get('/api/menu/admin/master-items/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        res = self.client.post('/api/menu/admin/master-items/', {'name': 'Hacker Dish'})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
