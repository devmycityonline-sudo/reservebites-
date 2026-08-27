"""Ordering availability enforcement — operating hours + temporary closure."""

import datetime
import uuid
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory
from rb.models import Branch, CustomerAddress, Restaurant
from rb.order_models import Cart, CartItem, TakeawaySettings
from rb.reservation_utils import WEEKDAY_KEYS
from rb.saas_billing_services import create_trial_subscription
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()
IST = ZoneInfo('Asia/Kolkata')

# Monday 2026-08-10 — used with patched timezone.now for deterministic hours checks.
OPEN_NOW = datetime.datetime(2026, 8, 10, 15, 0, tzinfo=IST)
CLOSED_NOW = datetime.datetime(2026, 8, 10, 23, 0, tzinfo=IST)


def _closed_weekday_hours(weekday: int) -> dict:
    """All days closed except the given weekday (10:00–22:00)."""
    hours = {}
    for index, key in enumerate(WEEKDAY_KEYS):
        if index == weekday:
            hours[key] = {'is_open': True, 'open': '10:00', 'close': '22:00'}
        else:
            hours[key] = {'is_open': False, 'open': '10:00', 'close': '22:00'}
    return hours


class OrderingAvailabilityTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='hours_owner',
            email='hours_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='hours_customer',
            email='hours_customer@test.com',
            password='pass12345',
            role='customer',
            phone='9876543210',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Hours Kitchen',
            slug='hours-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
            minimum_order_amount=Decimal('0.00'),
        )
        create_trial_subscription(self.restaurant)
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='hours-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            accepts_takeaway=True,
            operating_hours=_closed_weekday_hours(OPEN_NOW.weekday()),
        )
        TakeawaySettings.objects.create(branch=self.branch, is_enabled=True)
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Hours Bowl',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Test',
            city='Mumbai',
            state='Maharashtra',
            pincode='400001',
            is_default=True,
        )
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.add_url = '/api/cart/add/'
        self.place_url = '/api/orders/place/'
        self.takeaway_url = '/api/orders/takeaway/'

    def _add_payload(self):
        return {
            'branch_id': self.branch.id,
            'menu_item_id': self.menu_item.id,
            'quantity': 1,
            'service_type': 'delivery',
        }

    def _place_payload(self):
        return {
            'idempotency_key': str(uuid.uuid4()),
            'service_type': 'delivery',
            'payment_method': 'cod',
            'delivery_address_id': self.address.id,
        }

    def _takeaway_payload(self):
        return {
            'branch_id': self.branch.id,
            'items': [
                {
                    'menu_item_id': self.menu_item.id,
                    'quantity': 1,
                    'addon_ids': [],
                }
            ],
            'idempotency_key': str(uuid.uuid4()),
        }

    @patch('django.utils.timezone.now', return_value=CLOSED_NOW)
    def test_add_to_cart_allowed_outside_operating_hours(self, _mock_now):
        response = self.client.post(self.add_url, self._add_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(CartItem.objects.filter(cart__user=self.customer).exists())

    @patch('django.utils.timezone.now', return_value=CLOSED_NOW)
    def test_place_order_rejected_outside_operating_hours(self, _mock_now):
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        response = self.client.post(self.place_url, self._place_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('currently closed', str(response.data).lower())

    @patch('django.utils.timezone.now')
    def test_place_order_rejected_when_hours_close_after_add_to_cart(self, mock_now):
        """Race: cart populated while open; submit after hours close must fail."""
        mock_now.return_value = OPEN_NOW
        add_response = self.client.post(self.add_url, self._add_payload(), format='json')
        self.assertEqual(add_response.status_code, status.HTTP_200_OK)

        mock_now.return_value = CLOSED_NOW
        response = self.client.post(self.place_url, self._place_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('currently closed', str(response.data).lower())

    @patch('django.utils.timezone.now', return_value=CLOSED_NOW)
    def test_takeaway_order_rejected_outside_operating_hours(self, _mock_now):
        response = self.client.post(self.takeaway_url, self._takeaway_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('currently closed', str(response.data).lower())

    @patch('django.utils.timezone.now', return_value=OPEN_NOW)
    def test_add_to_cart_allowed_during_operating_hours(self, _mock_now):
        response = self.client.post(self.add_url, self._add_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(CartItem.objects.filter(cart__user=self.customer).exists())

    @patch('django.utils.timezone.now', return_value=CLOSED_NOW)
    def test_add_to_cart_allowed_when_temporarily_closed(self, _mock_now):
        self.restaurant.is_temporarily_closed = True
        self.restaurant.save(update_fields=['is_temporarily_closed'])

        response = self.client.post(self.add_url, self._add_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(CartItem.objects.filter(cart__user=self.customer).exists())
