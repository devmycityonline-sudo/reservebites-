from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from rb.models import Branch, Restaurant, Table


UserModel = get_user_model()


class PublicQrResolveTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner1',
            email='owner1@example.com',
            password='pass12345',
        )
        self.restaurant = Restaurant.objects.create(
            name='Test Restaurant',
            slug='test-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='main-branch',
            name='Main Branch',
            city='Ahmedabad',
            is_active=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=4,
        )
        self.client = APIClient()

    def test_resolves_table_qr_for_app_clients(self):
        response = self.client.get(
            '/api/public/qr/resolve/',
            {'code': f'https://reservebites.example/table/{self.table.qr_token}'},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['kind'], 'table')
        self.assertEqual(response.data['data']['table']['table_number'], 'T1')
        self.assertEqual(response.data['data']['frontend_path'], f'/table/{self.table.qr_token}')
        self.assertEqual(response.data['data']['api_path'], f'/api/table/{self.table.qr_token}/')

    def test_resolves_walkin_qr_for_app_clients(self):
        response = self.client.get(
            '/api/public/qr/resolve/',
            {'code': f'https://reservebites.example/walkin/{self.branch.walkin_qr_token}'},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['kind'], 'walkin')
        self.assertEqual(response.data['data']['branch']['restaurant_slug'], 'test-restaurant')
        self.assertEqual(response.data['data']['frontend_path'], f'/walkin/{self.branch.walkin_qr_token}')
        self.assertEqual(response.data['data']['api_path'], f'/api/walkin/{self.branch.id}/join/')

    def test_unknown_qr_returns_404(self):
        response = self.client.get('/api/public/qr/resolve/', {'code': 'not-a-real-qr'})

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(response.data['success'])