import datetime

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class OwnerRestaurantApiTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner-rest',
            email='owner-rest@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner Rest',
        )
        self.restaurant = Restaurant.objects.create(
            name='Owner Rest Place',
            slug='owner-rest-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='owner-rest-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_owner_can_fetch_restaurant_stats(self):
        response = self.client.get(f'/api/restaurants/my/{self.restaurant.id}/stats/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('branch_count', response.data['data'])

    def test_owner_can_patch_restaurant_profile(self):
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/',
            {'description': 'Updated profile text'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.description, 'Updated profile text')

    def test_owner_can_upload_banner_image(self):
        image = SimpleUploadedFile(
            'banner.png',
            b'\x89PNG\r\n\x1a\n',
            content_type='image/png',
        )
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/upload-image/',
            {'image': image, 'kind': 'banner'},
            format='multipart',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        self.assertTrue(self.restaurant.banner)

    def test_analytics_csv_export(self):
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/analytics/',
            {'export': 'csv', 'period': 'week'},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('text/csv', response['Content-Type'])
        self.assertIn(b'Total revenue', response.content)

    def test_settlements_csv_export(self):
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/settlements/',
            {'export': 'csv', 'branch_id': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('text/csv', response['Content-Type'])
        self.assertIn(b'Week start', response.content)


class OwnerMeApiTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner-me',
            email='owner-me@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner Me',
            phone='9000000001',
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_get_owner_me(self):
        response = self.client.get('/api/owner/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()['data']
        self.assertEqual(data['email'], 'owner-me@example.com')
        self.assertEqual(data['full_name'], 'Owner Me')

    def test_patch_owner_me_rejects_email(self):
        response = self.client.patch('/api/owner/me/', {'email': 'new@example.com'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_owner_me_updates_name_and_phone(self):
        response = self.client.patch(
            '/api/owner/me/',
            {'full_name': 'Updated Owner', 'phone': '9111111111'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.full_name, 'Updated Owner')
        self.assertEqual(self.owner.phone, '9111111111')
