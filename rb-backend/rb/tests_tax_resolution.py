"""Tests for 3-level GST tax cascade resolution."""

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CatalogRestaurant, FoodCategory, FoodItem, Restaurant
from rb.tax_models import PlatformTaxSetting, TaxCategory, TaxCategoryVersion
from rb.tax_resolution import get_effective_tax, split_tax

User = get_user_model()


class TaxResolutionTests(TestCase):
    def setUp(self):
        self.now = timezone.now()

        self.platform_tax = TaxCategory.objects.create(
            name='Platform Default 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.platform_tax,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )

        self.category_tax = TaxCategory.objects.create(
            name='Category Override 12%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.category_tax,
            cgst_percent=Decimal('6.00'),
            sgst_percent=Decimal('6.00'),
            igst_percent=Decimal('12.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )

        self.item_tax = TaxCategory.objects.create(
            name='Item Override 18%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.item_tax,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )

        PlatformTaxSetting.objects.update_or_create(
            pk=1,
            defaults={'default_tax_category': self.platform_tax},
        )

        self.food_category = FoodCategory.objects.create(
            name='Pizza',
            default_tax_category=self.category_tax,
        )

        self.owner = User.objects.create_user(
            username='owner-tax@example.com',
            email='owner-tax@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Rest',
            slug='test-rest-tax',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='main-tax-test',
            city='Bangalore',
            state='Karnataka',
            is_active=True,
            is_primary=True,
        )
        self.menu_category = MenuCategory.objects.create(
            branch=self.branch,
            food_category=self.food_category,
            name='Pizza',
            slug='pizza',
            is_active=True,
        )
        self.menu_item = MenuItem.objects.create(
            branch=self.branch,
            category=self.menu_category,
            name='Margherita',
            slug='margherita',
            base_price=Decimal('200.00'),
            is_active=True,
            is_available=True,
        )

        self.catalog_restaurant = CatalogRestaurant.objects.create(
            name='Catalog',
            location='Bangalore',
            rating=Decimal('4.5'),
        )
        self.food_item = FoodItem.objects.create(
            restaurant=self.catalog_restaurant,
            name='Catalog Pizza',
            price=Decimal('250.00'),
            category='Pizza',
        )

    def test_get_effective_tax_returns_item_override(self):
        self.menu_item.tax_category = self.item_tax
        self.menu_item.save(update_fields=['tax_category'])

        result = get_effective_tax(self.menu_item)
        self.assertEqual(result.id, self.item_tax.id)

    def test_get_effective_tax_falls_back_to_category_override(self):
        self.menu_item.tax_category = None
        self.menu_item.save(update_fields=['tax_category'])

        result = get_effective_tax(self.menu_item)
        self.assertEqual(result.id, self.category_tax.id)

    def test_get_effective_tax_falls_back_to_platform_default(self):
        self.food_category.default_tax_category = None
        self.food_category.save(update_fields=['default_tax_category'])
        self.menu_item.tax_category = None
        self.menu_item.save(update_fields=['tax_category'])

        result = get_effective_tax(self.menu_item, include_platform_default=True)
        self.assertEqual(result.id, self.platform_tax.id)

    def test_get_effective_tax_for_catalog_food_item_by_category_name(self):
        self.food_item.tax_category = None
        self.food_item.save(update_fields=['tax_category'])

        result = get_effective_tax(self.food_item)
        self.assertEqual(result.id, self.category_tax.id)

    def test_get_effective_tax_for_catalog_food_item_override(self):
        self.food_item.tax_category = self.item_tax
        self.food_item.save(update_fields=['tax_category'])

        result = get_effective_tax(self.food_item)
        self.assertEqual(result.id, self.item_tax.id)

    def test_split_tax_intra_state_uses_cgst_sgst(self):
        split = split_tax(self.platform_tax, 'Karnataka', 'Karnataka', as_of=self.now)
        self.assertFalse(split.is_inter_state)
        self.assertEqual(split.cgst_percent, Decimal('2.50'))
        self.assertEqual(split.sgst_percent, Decimal('2.50'))
        self.assertEqual(split.igst_percent, Decimal('0.00'))

    def test_split_tax_cross_state_uses_igst(self):
        split = split_tax(self.platform_tax, 'Karnataka', 'Maharashtra', as_of=self.now)
        self.assertTrue(split.is_inter_state)
        self.assertEqual(split.cgst_percent, Decimal('0.00'))
        self.assertEqual(split.sgst_percent, Decimal('0.00'))
        self.assertEqual(split.igst_percent, Decimal('5.00'))
