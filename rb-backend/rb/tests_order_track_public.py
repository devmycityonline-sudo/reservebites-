"""Public order tracking endpoint — delivery-safe fields without auth."""
import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CustomerAddress, Restaurant
from rb.order_models import Cart, CartItem, Order

User = get_user_model()


class PublicDeliveryOrderTrackTests(APITestCase):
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
        restaurant = Restaurant.objects.create(
            owner=owner,
            name='Track Kitchen',
            slug='track-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code='track-main',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Track Burger',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='9',
            area='Main Road',
            city='Mumbai',
            state='MH',
            pincode='400001',
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_delivery_track_public_without_auth_includes_timeline_fields(self):
        place = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(place.status_code, status.HTTP_201_CREATED)
        order_number = place.data['order_number']
        order = Order.objects.get(order_number=order_number)
        self.assertEqual(order.service_type, Order.ServiceType.DELIVERY)

        public_client = APIClient()
        track = public_client.get(f'/api/orders/track/{order_number}/')
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        data = track.data['data']
        self.assertEqual(data['order_number'], order_number)
        self.assertEqual(data['service_type'], 'delivery')
        self.assertEqual(data['restaurant_name'], 'Track Kitchen')
        self.assertIn('items', data)
        self.assertGreaterEqual(len(data['items']), 1)
        self.assertIn('status_logs', data)
        self.assertIn('delivery_address_text', data)
        self.assertNotIn('customer_name', data)
        self.assertNotIn('email', data)
