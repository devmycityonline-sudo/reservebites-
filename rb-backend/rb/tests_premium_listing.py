"""Tests for premium restaurant listing opt-in and discovery sort."""

import datetime
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from rb.models import Branch, Restaurant, User
from rb.premium_listing_services import (
    activate_premium_listing,
    expire_premium_listings,
    is_premium_listing_active,
    request_premium_listing,
)
from rb.test_utils.tax_fixtures import create_menu_item_with_tax


class PremiumListingTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='premium-owner',
            email='premium-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Premium Kitchen',
            slug='premium-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='premium-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            latitude=Decimal('19.0760900'),
            longitude=Decimal('72.8774260'),
        )
        cat = __import__('menu.models', fromlist=['MenuCategory']).MenuCategory.objects.create(
            branch=self.branch,
            name='Mains',
        )
        create_menu_item_with_tax(
            category=cat,
            branch=self.branch,
            name='Thali',
            base_price=Decimal('199.00'),
            is_active=True,
            is_available=True,
        )

    def test_activate_and_expire_premium_listing(self):
        activate_premium_listing(self.restaurant, duration_days=30)
        self.restaurant.refresh_from_db()
        self.assertTrue(is_premium_listing_active(self.restaurant))
        self.assertIsNotNone(self.restaurant.listing_boost_until)

        self.restaurant.listing_boost_until = timezone.now() - datetime.timedelta(days=1)
        self.restaurant.save(update_fields=['listing_boost_until'])
        self.assertFalse(is_premium_listing_active(self.restaurant))
        expired = expire_premium_listings()
        self.assertEqual(expired, 1)
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.listing_tier, Restaurant.ListingTier.STANDARD)

    def test_request_premium_listing_on_approved_restaurant(self):
        request_premium_listing(self.restaurant)
        self.restaurant.refresh_from_db()
        self.assertTrue(is_premium_listing_active(self.restaurant))

    def test_public_list_marks_premium_badge(self):
        activate_premium_listing(self.restaurant, duration_days=30)
        response = self.client.get('/api/public/restaurants/', {'city': 'Mumbai'})
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['slug'] == 'premium-kitchen')
        self.assertTrue(row['is_premium_listing'])
        self.assertEqual(row['premium_badge'], 'Premium')

    def test_register_opt_in_sets_premium_listing_requested(self):
        pending_owner = User.objects.create_user(
            username='pending-owner',
            email='pending-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        pending = Restaurant.objects.create(
            owner=pending_owner,
            name='Pending Place',
            slug='pending-place',
            city='Mumbai',
            approval_status=Restaurant.ApprovalStatus.PENDING,
            premium_listing_requested=True,
        )
        Branch.objects.create(
            restaurant=pending,
            name='Main',
            branch_code='pending-main',
            city='Mumbai',
            latitude=Decimal('19.0760900'),
            longitude=Decimal('72.8774260'),
        )
        admin = User.objects.create_user(
            username='premium-admin',
            email='premium-admin@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.client.force_authenticate(user=admin)
        response = self.client.post(f'/api/admin/restaurants/{pending.id}/approve/')
        self.assertEqual(response.status_code, 200)
        pending.refresh_from_db()
        self.assertTrue(is_premium_listing_active(pending))
        self.assertFalse(pending.premium_listing_requested)
