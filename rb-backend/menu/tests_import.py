from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, FoodCategory, Restaurant

User = get_user_model()

SAMPLE_CSV_HEADER = (
    'category,item_name,price,description,food_type,image_url,available,'
    'discount_percent,featured,prep_time_minutes,calories,tags'
)


def make_csv(*rows):
    lines = [SAMPLE_CSV_HEADER, *rows]
    return '\n'.join(lines).encode('utf-8')


class MenuItemImportTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner@example.com',
            email='owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = User.objects.create_user(
            username='other@example.com',
            email='other@example.com',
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
        self.import_url = f'/api/menu/branches/{self.branch.id}/items/import/'
        self.client.force_authenticate(user=self.owner)

    def _post_csv(self, content: bytes, filename='menu.csv'):
        uploaded = SimpleUploadedFile(filename, content, content_type='text/csv')
        return self.client.post(self.import_url, {'file': uploaded}, format='multipart')

    def test_happy_path_creates_categories_and_items(self):
        csv_bytes = make_csv(
            'Starters,Paneer Tikka,249,Smoky cottage cheese,veg,,yes,0,no,20,320,spicy',
            'Beverages,Masala Chai,49,,veg,,yes,0,no,,,',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        data = response.data['data']
        self.assertEqual(data['imported'], 2)
        self.assertEqual(data['failed'], 0)
        self.assertEqual(data['categories_created'], 2)
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 2)

        paneer = MenuItem.objects.get(branch=self.branch, name='Paneer Tikka')
        self.assertEqual(paneer.base_price, 249)
        self.assertEqual(paneer.food_type, MenuItem.FoodType.VEG)
        self.assertEqual(paneer.tags, ['spicy'])
        self.assertEqual(paneer.prep_time_minutes, 20)
        self.assertEqual(paneer.calories, 320)

    def test_partial_import_reports_bad_row(self):
        csv_bytes = make_csv(
            'Starters,Paneer Tikka,249,Smoky cottage cheese,veg,,yes,0,no,20,320,spicy',
            'Bad Row,,not-a-price,invalid,veg,,yes,0,no,,,',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['failed'], 1)
        self.assertEqual(len(data['errors']), 1)
        self.assertEqual(data['errors'][0]['row'], 3)
        self.assertIn('item_name', data['errors'][0]['message'].lower())
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 1)

    def test_bad_file_missing_required_columns(self):
        response = self._post_csv(b'category,description\nStarters,Yum\n')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('item_name', response.data['error'])
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 0)

    def test_platform_category_linking(self):
        FoodCategory.objects.create(name='Pizza')

        csv_bytes = make_csv(
            'Pizza,Margherita,199,Classic cheese pizza,veg,,yes,0,no,15,400,classic',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['categories_created'], 1)

        category = MenuCategory.objects.get(branch=self.branch, name='Pizza')
        self.assertIsNotNone(category.food_category_id)
        self.assertEqual(category.food_category.name, 'Pizza')

        item = MenuItem.objects.get(branch=self.branch, name='Margherita')
        self.assertEqual(item.category_id, category.id)

    def test_existing_branch_category_is_reused(self):
        category = MenuCategory.objects.create(
            branch=self.branch,
            name='Starters',
            is_active=True,
        )
        csv_bytes = make_csv('Starters,Soup,99,Hot soup,veg,,yes,0,no,,,')

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['categories_created'], 0)
        self.assertEqual(MenuCategory.objects.filter(branch=self.branch).count(), 1)

        item = MenuItem.objects.get(branch=self.branch, name='Soup')
        self.assertEqual(item.category_id, category.id)

    def test_non_owner_is_forbidden(self):
        self.client.force_authenticate(user=self.other_owner)
        csv_bytes = make_csv('Starters,Paneer Tikka,249,,veg,,yes,0,no,,,')
        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
