from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant
from rb.order_models import RestaurantFavorite

User = get_user_model()


class RestaurantFavoriteTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='fav_customer',
            email='fav_customer@test.com',
            password='pass12345',
            role='customer',
        )
        self.other_customer = User.objects.create_user(
            username='fav_other',
            email='fav_other@test.com',
            password='pass12345',
            role='customer',
        )
        owner = User.objects.create_user(
            username='fav_owner',
            email='fav_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Favorite Kitchen',
            slug='favorite-kitchen',
            is_active=True,
            approval_status='approved',
            cuisine_types=['North Indian'],
            service_types=['dine_in'],
            avg_cost_for_two=800,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='fav-main',
            is_active=True,
            is_primary=True,
            city='Ahmedabad',
        )
        self.other_restaurant = Restaurant.objects.create(
            owner=owner,
            name='Other Spot',
            slug='other-spot',
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=self.other_restaurant,
            name='Downtown',
            branch_code='fav-other',
            is_active=True,
            is_primary=True,
        )

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.anon_client = APIClient()

    def test_list_returns_only_current_user_favorites(self):
        RestaurantFavorite.objects.create(user=self.customer, restaurant=self.restaurant)
        RestaurantFavorite.objects.create(user=self.other_customer, restaurant=self.other_restaurant)

        response = self.client.get('/api/favorites/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['id'], self.restaurant.id)
        self.assertEqual(response.data[0]['branch_id'], self.branch.id)

    def test_add_favorite_succeeds(self):
        response = self.client.post('/api/favorites/', {'restaurant_id': self.restaurant.id}, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['id'], self.restaurant.id)
        self.assertTrue(
            RestaurantFavorite.objects.filter(user=self.customer, restaurant=self.restaurant).exists()
        )

    def test_duplicate_add_is_idempotent(self):
        RestaurantFavorite.objects.create(user=self.customer, restaurant=self.restaurant)

        response = self.client.post('/api/favorites/', {'restaurant_id': self.restaurant.id}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['id'], self.restaurant.id)
        self.assertEqual(
            RestaurantFavorite.objects.filter(user=self.customer, restaurant=self.restaurant).count(),
            1,
        )

    def test_remove_favorite_succeeds(self):
        RestaurantFavorite.objects.create(user=self.customer, restaurant=self.restaurant)

        response = self.client.delete(f'/api/favorites/{self.restaurant.id}/')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(
            RestaurantFavorite.objects.filter(user=self.customer, restaurant=self.restaurant).exists()
        )

    def test_check_restaurant_favorited(self):
        RestaurantFavorite.objects.create(user=self.customer, restaurant=self.restaurant)

        response = self.client.get('/api/favorites/', {'restaurant_id': self.restaurant.id})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['is_favorited'])

        other_response = self.client.get('/api/favorites/', {'restaurant_id': self.other_restaurant.id})
        self.assertFalse(other_response.data['is_favorited'])

    def test_unauthenticated_access_blocked(self):
        for method, url, kwargs in [
            ('get', '/api/favorites/', {}),
            ('post', '/api/favorites/', {'data': {'restaurant_id': self.restaurant.id}, 'format': 'json'}),
            ('delete', f'/api/favorites/{self.restaurant.id}/', {}),
        ]:
            response = getattr(self.anon_client, method)(url, **kwargs)
            self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
