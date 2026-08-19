"""Combo GST — apportioned per-component tax lines."""

from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from menu.combo_services import compute_combo_base_price
from menu.combo_tax_lines import (
    apportion_combo_item_total,
    build_combo_taxable_lines,
    group_item_tax_lines,
    merge_tax_line_results,
)
from menu.models import MenuCategory, MenuComboComponent, MenuItem
from menu.tests_combo import ComboMenuTestMixin
from rb.models import Branch, Restaurant, User
from rb.tax_engine import compute_order_tax
from rb.tax_models import TaxCategory, TaxCategoryVersion
from rb.tax_services import build_tax_lines_from_order_item_dicts
from rb.test_utils.tax_fixtures import create_menu_item_with_tax


class ComboTaxLineTests(ComboMenuTestMixin, TestCase):
    def setUp(self):
        self.setUpBranchMenu()
        self.now = timezone.now()

        self.food_tax = TaxCategory.objects.create(
            name='Combo Audit Food 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.beverage_tax = TaxCategory.objects.create(
            name='Combo Audit Beverage 18%',
            hsn_sac_code='22021010',
            applies_to='beverage',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.food_tax,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            effective_from=self.now - timedelta(days=1),
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.beverage_tax,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            effective_from=self.now - timedelta(days=1),
        )

        self.burger.tax_category = self.food_tax
        self.burger.tax_category_locked = True
        self.burger.save(update_fields=['tax_category', 'tax_category_locked'])

        self.soda = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Packaged Soda',
            base_price=Decimal('60.00'),
            is_active=True,
            is_available=True,
            tax_category=self.beverage_tax,
        )

        self.combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Value Meal',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        MenuComboComponent.objects.create(
            combo_item=self.combo,
            component_item=self.burger,
            quantity=1,
            sort_order=0,
        )
        MenuComboComponent.objects.create(
            combo_item=self.combo,
            component_item=self.soda,
            quantity=1,
            sort_order=1,
        )
        self.combo.base_price = compute_combo_base_price(self.combo)
        self.combo.save(update_fields=['base_price'])

    def _combo_line_dict(self, *, item_total=None, quantity=1):
        total = item_total if item_total is not None else Decimal('180.00')
        return {
            'menu_item': self.combo,
            'variant': None,
            'menu_item_name': self.combo.name,
            'quantity': quantity,
            'item_total': total,
        }

    def test_mixed_rate_combo_tax_is_apportioned_not_flat_parent_rate(self):
        line_dicts = [self._combo_line_dict()]
        tax_lines = build_tax_lines_from_order_item_dicts(line_dicts)
        self.assertEqual(len(tax_lines), 2)
        self.assertEqual(tax_lines[0].amount, Decimal('120.00'))
        self.assertEqual(tax_lines[1].amount, Decimal('60.00'))
        self.assertEqual(tax_lines[0].tax_category_id, self.food_tax.id)
        self.assertEqual(tax_lines[1].tax_category_id, self.beverage_tax.id)

        tax_result = compute_order_tax(
            lines=tax_lines,
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        self.assertEqual(tax_result.tax_amount, Decimal('16.80'))
        self.assertEqual(tax_result.lines[0].tax_amount, Decimal('6.00'))
        self.assertEqual(tax_result.lines[1].tax_amount, Decimal('10.80'))

    def test_build_combo_taxable_lines_rejects_explicit_zero_quantity(self):
        with self.assertRaises(ValueError) as ctx:
            build_combo_taxable_lines(
                line_index=0,
                item_dict=self._combo_line_dict(quantity=0),
            )
        self.assertIn('must be at least 1', str(ctx.exception))
        self.assertIn('0', str(ctx.exception))

    def test_single_rate_combo_matches_previous_flat_total(self):
        fries = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Fries',
            base_price=Decimal('60.00'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        single_rate_combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Burger Combo',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        MenuComboComponent.objects.create(
            combo_item=single_rate_combo,
            component_item=self.burger,
            quantity=1,
        )
        MenuComboComponent.objects.create(
            combo_item=single_rate_combo,
            component_item=fries,
            quantity=1,
        )
        single_rate_combo.base_price = compute_combo_base_price(single_rate_combo)
        single_rate_combo.save(update_fields=['base_price'])

        line_dict = {
            'menu_item': single_rate_combo,
            'menu_item_name': single_rate_combo.name,
            'item_total': Decimal('180.00'),
            'quantity': 1,
        }
        expanded = build_tax_lines_from_order_item_dicts([line_dict])
        self.assertEqual(len(expanded), 2)

        expanded_tax = compute_order_tax(
            lines=expanded,
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        flat_tax = compute_order_tax(
            lines=[
                expanded[0].__class__(
                    key='line:0',
                    description=single_rate_combo.name,
                    tax_category_id=self.food_tax.id,
                    amount=Decimal('180.00'),
                    quantity=1,
                    menu_item_id=single_rate_combo.id,
                    liable_entity='restaurant',
                )
            ],
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        self.assertEqual(expanded_tax.tax_amount, Decimal('9.00'))
        self.assertEqual(flat_tax.tax_amount, Decimal('9.00'))

    def test_apportionment_reconciles_rounding_on_last_component(self):
        side = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Side',
            base_price=Decimal('33.33'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        rounding_combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Rounding Combo',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        MenuComboComponent.objects.create(
            combo_item=rounding_combo,
            component_item=self.burger,
            quantity=1,
        )
        MenuComboComponent.objects.create(
            combo_item=rounding_combo,
            component_item=side,
            quantity=1,
        )
        rounding_combo.base_price = compute_combo_base_price(rounding_combo)
        rounding_combo.save(update_fields=['base_price'])

        item_total = Decimal('100.00')
        apportioned = apportion_combo_item_total(rounding_combo, item_total)
        self.assertEqual(len(apportioned), 2)
        self.assertEqual(sum(amount for _, amount in apportioned), item_total)

    def test_combo_discount_is_apportioned_across_components(self):
        discounted_combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Discounted Meal',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            discount_percent=Decimal('10'),
            is_active=True,
            is_available=True,
            tax_category=self.food_tax,
        )
        MenuComboComponent.objects.create(
            combo_item=discounted_combo,
            component_item=self.burger,
            quantity=1,
        )
        MenuComboComponent.objects.create(
            combo_item=discounted_combo,
            component_item=self.soda,
            quantity=1,
        )
        discounted_combo.base_price = compute_combo_base_price(discounted_combo)
        discounted_combo.save(update_fields=['base_price'])

        item_total = Decimal('162.00')  # 180 - 10%
        line_dicts = [
            {
                'menu_item': discounted_combo,
                'menu_item_name': discounted_combo.name,
                'item_total': item_total,
                'quantity': 1,
            }
        ]
        tax_lines = build_tax_lines_from_order_item_dicts(line_dicts)
        self.assertEqual(sum(line.amount for line in tax_lines), item_total)
        self.assertEqual(tax_lines[0].amount, Decimal('108.00'))
        self.assertEqual(tax_lines[1].amount, Decimal('54.00'))

        tax_result = compute_order_tax(
            lines=tax_lines,
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        self.assertEqual(tax_result.tax_amount, Decimal('15.12'))

    def test_grouped_order_item_totals_match_component_sums(self):
        line_dicts = [self._combo_line_dict()]
        tax_lines = build_tax_lines_from_order_item_dicts(line_dicts)
        tax_result = compute_order_tax(
            lines=tax_lines,
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        grouped = group_item_tax_lines([line for line in tax_result.lines if not line.is_fee])
        self.assertEqual(len(grouped), 1)

        merged = grouped[0]
        component_lines = [line for line in tax_result.lines if ':comp:' in line.key]
        self.assertEqual(
            merged.taxable_value,
            sum(line.taxable_value for line in component_lines),
        )
        self.assertEqual(
            merged.tax_amount,
            sum(line.tax_amount for line in component_lines),
        )
        self.assertEqual(merged.tax_amount, Decimal('16.80'))

    def test_merge_tax_line_results_sums_amount_fields(self):
        line_dicts = [self._combo_line_dict()]
        tax_lines = build_tax_lines_from_order_item_dicts(line_dicts)
        tax_result = compute_order_tax(
            lines=tax_lines,
            branch_state='Karnataka',
            customer_state='Karnataka',
            as_of=self.now,
        )
        component_lines = [line for line in tax_result.lines if ':comp:' in line.key]
        merged = merge_tax_line_results(component_lines)
        self.assertEqual(merged.tax_amount, Decimal('16.80'))
        self.assertEqual(merged.taxable_value, Decimal('180.00'))
