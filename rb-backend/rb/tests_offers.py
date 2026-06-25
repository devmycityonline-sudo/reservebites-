from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.offer_models import Offer

UserModel = get_user_model()


class OwnerOfferApiTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='offer-owner',
            email='offer-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Offer Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Offer Bistro',
            slug='offer-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='offer-main',
            name='Main',
            city='Delhi',
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.now = timezone.now()

    def test_owner_can_create_and_list_offers(self):
        create_response = self.client.post(
            '/api/offers/',
            {
                'restaurantId': self.restaurant.id,
                'title': 'Weekend Deal',
                'code': 'WEEKEND20',
                'type': 'FLAT',
                'discountType': 'PERCENTAGE',
                'discountValue': '20.00',
                'startDate': self.now.isoformat(),
                'endDate': (self.now + timedelta(days=7)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_response.data['code'], 'WEEKEND20')

        list_response = self.client.get('/api/offers/', {'restaurantId': self.restaurant.id})
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_owner_can_toggle_offer(self):
        offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Lunch',
            code='LUNCH10',
            type='percentage',
            discount_type='percentage',
            discount_value='10.00',
            start_date=self.now,
            end_date=self.now + timedelta(days=3),
            is_active=True,
        )
        response = self.client.post(f'/api/offers/{offer.id}/toggle/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        offer.refresh_from_db()
        self.assertFalse(offer.is_active)
