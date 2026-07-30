"""Customer order tracking — auth + ownership required (no public enumeration)."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant
from rb.order_models import Order

User = get_user_model()


class OwnedOrderTrackTests(APITestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='track_owner',
            email='track_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='track_customer',
            email='track_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Track Customer',
        )
        self.other_customer = User.objects.create_user(
            username='track_other',
            email='track_other@test.com',
            password='pass12345',
            role='customer',
            full_name='Other Customer',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Track Kitchen',
            slug='track-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='track-main',
            is_active=True,
            is_primary=True,
        )

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        other_token = RefreshToken.for_user(self.other_customer)
        self.other_client = APIClient()
        self.other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')

    def _create_order(self, *, user, order_number='RBTRACK01'):
        return Order.objects.create(
            order_number=order_number,
            user=user,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.PREPARING,
            subtotal=Decimal('150.00'),
            tax_amount=Decimal('7.50'),
            delivery_fee=Decimal('40.00'),
            total_amount=Decimal('197.50'),
        )

    def test_track_rejects_unauthenticated(self):
        order = self._create_order(user=self.customer)
        public_client = APIClient()
        track = public_client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(track.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_track_owner_succeeds(self):
        order = self._create_order(user=self.customer)
        track = self.client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        data = track.data['data']
        self.assertEqual(data['order_number'], order.order_number)
        self.assertEqual(data['service_type'], 'delivery')
        self.assertEqual(data['restaurant_name'], 'Track Kitchen')
        self.assertIn('items', data)
        self.assertIn('status_logs', data)
        self.assertNotIn('customer_name', data)
        self.assertNotIn('email', data)

    def test_track_rejects_other_customer(self):
        order = self._create_order(user=self.customer)
        track = self.other_client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(track.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotIn('items', track.data.get('data') or {})
