from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import CustomerAddress

User = get_user_model()


class CustomerAddressValidationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='addr_customer',
            email='addr_customer@test.com',
            password='pass12345',
            role='customer',
        )
        token = RefreshToken.for_user(self.user)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = '/api/profile/addresses/'
        self.valid = {
            'label': 'home',
            'house_no': '12B',
            'floor': '3rd',
            'building': 'Shyam Residency',
            'landmark': 'Near D-Mart',
            'area': 'Vastrapur',
            'city': 'Ahmedabad',
            'state': 'Gujarat',
            'pincode': '380015',
            'is_default': True,
        }

    def test_valid_address_creates(self):
        response = self.client.post(self.url, self.valid, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(CustomerAddress.objects.filter(user=self.user).count(), 1)
        self.assertEqual(response.data['pincode'], '380015')

    def test_empty_required_fields_rejected(self):
        payload = {**self.valid, 'house_no': '', 'building': '', 'area': '', 'city': '', 'state': '', 'pincode': ''}
        response = self.client.post(self.url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('house_no', 'building', 'area', 'city', 'state', 'pincode'):
            self.assertIn(field, response.data)

    def test_garbage_text_rejected(self):
        payload = {
            **self.valid,
            'house_no': '!!!',
            'building': '@@@',
            'area': '###',
            'city': '12345',
            'state': '999',
        }
        response = self.client.post(self.url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('house_no', response.data)
        self.assertIn('building', response.data)
        self.assertIn('area', response.data)
        self.assertIn('city', response.data)
        self.assertIn('state', response.data)

    def test_short_building_rejected(self):
        payload = {**self.valid, 'building': 'A'}
        response = self.client.post(self.url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('building', response.data)

    def test_garbage_pincode_rejected(self):
        for pin in ('12345', 'abcdef', '38001a', ''):
            response = self.client.post(self.url, {**self.valid, 'pincode': pin}, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, pin)
            self.assertIn('pincode', response.data)

    def test_optional_floor_landmark_can_be_blank(self):
        payload = {**self.valid, 'floor': '', 'landmark': ''}
        response = self.client.post(self.url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_second_home_rejected(self):
        first = self.client.post(self.url, self.valid, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self.client.post(
            self.url,
            {**self.valid, 'house_no': '99', 'is_default': False},
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('label', second.data)

    def test_legacy_duplicate_home_can_still_be_edited(self):
        a = CustomerAddress.objects.create(user=self.user, **{**self.valid, 'house_no': '1'})
        b = CustomerAddress.objects.create(
            user=self.user,
            label='home',
            house_no='2',
            building='Other Residency',
            area='Navrangpura',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380009',
            is_default=False,
        )
        response = self.client.patch(
            f'{self.url}{b.id}/',
            {'house_no': '2B'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['house_no'], '2B')
        self.assertEqual(CustomerAddress.objects.filter(user=self.user, label='home').count(), 2)
        # silence unused
        self.assertTrue(a.id)

    def test_other_requires_nickname(self):
        response = self.client.post(
            self.url,
            {**self.valid, 'label': 'other', 'nickname': '', 'is_default': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('nickname', response.data)

    def test_other_with_nickname_creates(self):
        response = self.client.post(
            self.url,
            {
                **self.valid,
                'label': 'other',
                'nickname': "Mom's House",
                'is_default': False,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['nickname'], "Mom's House")
        self.assertEqual(response.data['label'], 'other')
