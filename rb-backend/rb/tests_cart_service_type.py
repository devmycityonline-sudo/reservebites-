"""Cart service_type coverage for takeaway and drive-through."""
import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant
from rb.order_models import Cart, DriveThroughSettings, Order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class CartServiceTypeTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='cart_svc_customer',
            email='cart_svc_customer@test.com',
            password='pass12345',
            role='customer',
        )
        owner = User.objects.create_user(
            username='cart_svc_owner',
            email='cart_svc_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Cart Service Kitchen',
            slug='cart-service-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='cart-svc-main',
            is_active=True,
            is_primary=True,
        )
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Cart Burger',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def _add_to_cart(self, service_type: str):
        return self.client.post(
            '/api/cart/add/',
            {
                'branch_id': self.branch.id,
                'menu_item_id': self.menu_item.id,
                'quantity': 1,
                'service_type': service_type,
            },
            format='json',
        )

    def test_delivery_cart_service_type_unchanged(self):
        response = self._add_to_cart('delivery')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_type'], 'delivery')
        cart = Cart.objects.get(user=self.customer)
        self.assertEqual(cart.service_type, 'delivery')
        self.assertEqual(response.data['delivery_fee'], '40.00')

    def test_dine_in_cart_service_type_unchanged(self):
        response = self._add_to_cart('dine_in')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_type'], 'dine_in')
        self.assertEqual(response.data['delivery_fee'], '0.00')

    def test_takeaway_cart_persists_service_type(self):
        response = self._add_to_cart('takeaway')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_type'], 'takeaway')
        cart = Cart.objects.get(user=self.customer)
        self.assertEqual(cart.service_type, 'takeaway')
        self.assertEqual(response.data['delivery_fee'], '0.00')

    def test_drive_through_cart_persists_service_type(self):
        response = self._add_to_cart('drive_through')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_type'], 'drive_through')
        cart = Cart.objects.get(user=self.customer)
        self.assertEqual(cart.service_type, 'drive_through')
        self.assertEqual(response.data['delivery_fee'], '0.00')

    def test_invalid_cart_service_type_rejected(self):
        response = self._add_to_cart('kiosk')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_drive_through_cart_can_place_via_dedicated_endpoint(self):
        self._add_to_cart('drive_through')
        response = self.client.post(
            '/api/orders/drive-through/',
            {
                'branch_id': self.branch.id,
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
                'idempotency_key': str(uuid.uuid4()),
                'pickup_slot': 'asap',
                'pickup_minutes': 15,
                'vehicle_number': 'MH02AB1234',
                'payment_method': 'cash',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order_number = response.data['data']['order_number']
        order = Order.objects.get(order_number=order_number)
        self.assertEqual(order.service_type, 'drive_through')
        cart = Cart.objects.get(user=self.customer)
        self.assertEqual(cart.service_type, 'drive_through')
