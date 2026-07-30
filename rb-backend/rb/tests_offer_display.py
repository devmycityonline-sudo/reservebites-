"""Tests for public offer display name resolution."""

import datetime
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant, User
from rb.offer_display import build_offer_display_maps, offer_public_serializer_context
from rb.offer_models import Offer
from rb.offer_serializers import OfferPublicSerializer
from rb.test_utils.tax_fixtures import create_menu_item_with_tax


class OfferDisplayTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='offer-display-owner',
            email='offer-display-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Display Kitchen',
            slug='display-kitchen',
            owner=self.owner,
            city='Mumbai',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='display-main',
            city='Mumbai',
            is_active=True,
        )
        self.pizza_cat = MenuCategory.objects.create(branch=self.branch, name='Pizza')
        self.capsicum = create_menu_item_with_tax(
            category=self.pizza_cat,
            branch=self.branch,
            name='Capsicum Pizza',
            base_price=Decimal('90.00'),
            is_active=True,
            is_available=True,
        )
        self.cheese = create_menu_item_with_tax(
            category=self.pizza_cat,
            branch=self.branch,
            name='Cheese Pizza',
            base_price=Decimal('80.00'),
            is_active=True,
            is_available=True,
        )
        now = timezone.now()

        self.bogo = Offer.objects.create(
            restaurant=self.restaurant,
            title='B2G1',
            code='B2G1TEST',
            type=Offer.OfferType.BOGO,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('100'),
            buy_quantity=2,
            get_quantity=1,
            start_date=now - datetime.timedelta(days=1),
            end_date=now + datetime.timedelta(days=30),
            rules={
                'buy_item_ids': [self.capsicum.id],
                'get_item_ids': [self.cheese.id],
                'buy_quantity': 2,
                'get_quantity': 1,
            },
        )
        self.item_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Pizza deal',
            code='PIZZA20',
            type=Offer.OfferType.ITEM,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('20'),
            applicable_to=[self.capsicum.id, self.cheese.id],
            start_date=now - datetime.timedelta(days=1),
            end_date=now + datetime.timedelta(days=30),
        )
        self.category_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Pizza category',
            code='CATPIZZA',
            type=Offer.OfferType.CATEGORY,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('15'),
            applicable_to=[self.pizza_cat.id],
            start_date=now - datetime.timedelta(days=1),
            end_date=now + datetime.timedelta(days=30),
        )

    def test_build_offer_display_maps_batches_lookups(self):
        maps = build_offer_display_maps([self.bogo, self.item_offer, self.category_offer])
        self.assertEqual(maps['items_by_id'][self.capsicum.id]['name'], 'Capsicum Pizza')
        self.assertEqual(maps['items_by_id'][self.capsicum.id]['base_price'], Decimal('90.00'))
        self.assertEqual(maps['items_by_id'][self.cheese.id]['name'], 'Cheese Pizza')
        self.assertEqual(maps['items_by_id'][self.cheese.id]['base_price'], Decimal('80.00'))
        self.assertEqual(maps['category_names_by_id'][self.pizza_cat.id], 'Pizza')

    def test_public_serializer_includes_resolved_names(self):
        offers = [self.bogo, self.item_offer, self.category_offer]
        data = OfferPublicSerializer(
            offers,
            many=True,
            context=offer_public_serializer_context(offers),
        ).data
        bogo_payload = next(row for row in data if row['code'] == 'B2G1TEST')
        self.assertEqual(bogo_payload['bogoBuyItems'][0]['name'], 'Capsicum Pizza')
        self.assertEqual(bogo_payload['bogoBuyItems'][0]['price'], '90.00')
        self.assertEqual(bogo_payload['bogoGetItems'][0]['name'], 'Cheese Pizza')
        self.assertEqual(bogo_payload['bogoGetItems'][0]['price'], '80.00')

        item_payload = next(row for row in data if row['code'] == 'PIZZA20')
        self.assertEqual(item_payload['applicableItemNames'], ['Capsicum Pizza', 'Cheese Pizza'])

        cat_payload = next(row for row in data if row['code'] == 'CATPIZZA')
        self.assertEqual(cat_payload['applicableCategoryNames'], ['Pizza'])
