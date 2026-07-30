"""Tests for the shared GST tax engine."""

from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from rb.tax_engine import (
    MissingTaxCategoryError,
    TaxableLineInput,
    compute_order_tax,
    get_active_tax_version,
    reverse_snapshotted_tax,
)
from rb.tax_models import TaxCategory, TaxCategoryVersion


class TaxEngineTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.food = TaxCategory.objects.create(
            name='Test Food 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.drink = TaxCategory.objects.create(
            name='Test Drink 18%',
            hsn_sac_code='2202',
            applies_to='beverage',
            is_active=True,
        )
        self.food_v1 = TaxCategoryVersion.objects.create(
            tax_category=self.food,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=30),
            effective_to=self.now + timedelta(hours=1),
        )
        self.food_v2 = TaxCategoryVersion.objects.create(
            tax_category=self.food,
            cgst_percent=Decimal('6.00'),
            sgst_percent=Decimal('6.00'),
            igst_percent=Decimal('12.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now + timedelta(hours=1),
            effective_to=None,
        )
        self.drink_v1 = TaxCategoryVersion.objects.create(
            tax_category=self.drink,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=30),
            effective_to=None,
        )

    def test_midday_rate_change_does_not_affect_earlier_orders(self):
        before = self.now
        after = self.now + timedelta(hours=2)
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            )
        ]
        early = compute_order_tax(lines=lines, as_of=before, branch_state='KA', customer_state='KA')
        late = compute_order_tax(lines=lines, as_of=after, branch_state='KA', customer_state='KA')
        self.assertEqual(early.tax_amount, Decimal('5.00'))
        self.assertEqual(late.tax_amount, Decimal('12.00'))
        self.assertEqual(early.lines[0].tax_version_id, self.food_v1.id)
        self.assertEqual(late.lines[0].tax_version_id, self.food_v2.id)

    def test_boundary_effective_from_uses_new_rate(self):
        boundary = self.food_v2.effective_from
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            )
        ]
        result = compute_order_tax(
            lines=lines, as_of=boundary, branch_state='KA', customer_state='KA'
        )
        self.assertEqual(result.lines[0].tax_version_id, self.food_v2.id)
        self.assertEqual(get_active_tax_version(self.food.id, as_of=boundary).id, self.food_v2.id)

    def test_discount_prorated_across_categories(self):
        lines = [
            TaxableLineInput(
                key='food',
                description='Meal',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            ),
            TaxableLineInput(
                key='drink',
                description='Cola',
                tax_category_id=self.drink.id,
                amount=Decimal('100.00'),
            ),
        ]
        # ₹20 discount across equal lines → ₹10 each; food 5% of 90, drink 18% of 90
        result = compute_order_tax(
            lines=lines,
            discount_amount=Decimal('20.00'),
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
        )
        by_key = {line.key: line for line in result.lines}
        self.assertEqual(by_key['food'].discount_share, Decimal('10.00'))
        self.assertEqual(by_key['drink'].discount_share, Decimal('10.00'))
        self.assertEqual(by_key['food'].tax_amount, Decimal('4.50'))
        self.assertEqual(by_key['drink'].tax_amount, Decimal('16.20'))

    def test_interstate_uses_igst(self):
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            )
        ]
        result = compute_order_tax(
            lines=lines,
            as_of=self.now,
            branch_state='Karnataka',
            customer_state='Maharashtra',
        )
        self.assertTrue(result.is_inter_state)
        self.assertEqual(result.igst_amount, Decimal('5.00'))
        self.assertEqual(result.cgst_amount, Decimal('0.00'))
        self.assertEqual(result.sgst_amount, Decimal('0.00'))

    def test_refund_reverses_snapshot_not_current_rate(self):
        snapshot = [
            {
                'taxable_value': '90.00',
                'cgst_amount': '2.25',
                'sgst_amount': '2.25',
                'igst_amount': '0',
                'cess_amount': '0',
                'tax_amount': '4.50',
            }
        ]
        # Even if current rates changed, reverse uses snapshot
        reversed_tax = reverse_snapshotted_tax(snapshot)
        self.assertEqual(reversed_tax['tax_amount'], Decimal('4.50'))
        self.assertEqual(reversed_tax['cgst_amount'], Decimal('2.25'))

    def test_missing_tax_category_blocks_checkout(self):
        lines = [
            TaxableLineInput(
                key='1',
                description='Broken item',
                tax_category_id=None,
                amount=Decimal('50.00'),
            )
        ]
        with self.assertRaises(MissingTaxCategoryError):
            compute_order_tax(lines=lines, as_of=self.now, branch_state='KA', customer_state='KA')

    def test_inactive_tax_category_fails_closed_even_with_valid_version(self):
        """Deactivating a category must stop checkout despite a covering version."""
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            )
        ]
        self.assertIsNotNone(get_active_tax_version(self.food.id, as_of=self.now))
        self.food.is_active = False
        self.food.save(update_fields=['is_active'])
        self.assertIsNone(get_active_tax_version(self.food.id, as_of=self.now))
        with self.assertRaises(MissingTaxCategoryError):
            compute_order_tax(lines=lines, as_of=self.now, branch_state='KA', customer_state='KA')

    def test_reactivating_tax_category_restores_checkout(self):
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=self.food.id,
                amount=Decimal('100.00'),
            )
        ]
        self.food.is_active = False
        self.food.save(update_fields=['is_active'])
        with self.assertRaises(MissingTaxCategoryError):
            compute_order_tax(lines=lines, as_of=self.now, branch_state='KA', customer_state='KA')

        self.food.is_active = True
        self.food.save(update_fields=['is_active'])
        result = compute_order_tax(
            lines=lines, as_of=self.now, branch_state='KA', customer_state='KA'
        )
        self.assertEqual(result.tax_amount, Decimal('5.00'))
        self.assertEqual(result.lines[0].tax_version_id, self.food_v1.id)

    def test_platform_fee_splits_tax_by_gstin(self):
        """Food + delivery (restaurant) vs platform fee (platform) stay separate for filing."""
        delivery = TaxCategory.objects.create(
            name='Test Delivery',
            hsn_sac_code='996511',
            applies_to='delivery',
            is_active=True,
            is_system=True,
        )
        platform = TaxCategory.objects.create(
            name='Test Platform Fee',
            hsn_sac_code='998599',
            applies_to='platform',
            is_active=True,
            is_system=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=delivery,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        TaxCategoryVersion.objects.create(
            tax_category=platform,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )

        rest_gstin = '29RESTGSTIN0001'
        plat_gstin = '29PLATGSTIN0001'
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='food',
                    description='Thali',
                    tax_category_id=self.food.id,
                    amount=Decimal('100.00'),
                )
            ],
            delivery_fee=Decimal('40.00'),
            platform_fee=Decimal('10.00'),
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
            restaurant_gstin=rest_gstin,
            platform_gstin=plat_gstin,
            platform_state='KA',
        )

        by_key = {line.key: line for line in result.lines}
        self.assertEqual(by_key['food'].liable_entity, 'restaurant')
        self.assertEqual(by_key['food'].gstin, rest_gstin)
        self.assertEqual(by_key['fee:delivery'].liable_entity, 'restaurant')
        self.assertEqual(by_key['fee:delivery'].gstin, rest_gstin)
        self.assertEqual(by_key['fee:platform'].liable_entity, 'platform')
        self.assertEqual(by_key['fee:platform'].gstin, plat_gstin)

        # Food 5% of 100 = 5; delivery 18% of 40 = 7.20; platform 18% of 10 = 1.80
        self.assertEqual(result.restaurant.tax_amount, Decimal('12.20'))
        self.assertEqual(result.platform.tax_amount, Decimal('1.80'))
        self.assertEqual(result.restaurant.gstin, rest_gstin)
        self.assertEqual(result.platform.gstin, plat_gstin)

        # Filing totals must not be collapsed into a single invoice-liable amount
        self.assertNotEqual(result.restaurant.tax_amount, result.tax_amount)
        self.assertEqual(
            result.restaurant.tax_amount + result.platform.tax_amount,
            result.tax_amount,
        )
        # Explicit: never treat payment tax_amount as the restaurant invoice liability
        self.assertNotEqual(result.tax_amount, result.restaurant.tax_amount)
        self.assertNotEqual(result.tax_amount, result.platform.tax_amount)
    def test_cess_is_charged_on_line_and_totals(self):
        """Compensation cess from active version is rounded per line and included in grand total."""
        soda = TaxCategory.objects.create(
            name='Aerated Beverage',
            hsn_sac_code='220210',
            applies_to='beverage',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=soda,
            cgst_percent=Decimal('14.00'),
            sgst_percent=Decimal('14.00'),
            igst_percent=Decimal('28.00'),
            cess_percent=Decimal('12.00'),
            effective_from=self.now - timedelta(days=1),
        )
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='soda',
                    description='Cola',
                    tax_category_id=soda.id,
                    amount=Decimal('100.00'),
                )
            ],
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
        )
        line = result.lines[0]
        self.assertEqual(line.cess_percent, Decimal('12.00'))
        self.assertEqual(line.cess_amount, Decimal('12.00'))
        self.assertEqual(line.cgst_amount, Decimal('14.00'))
        self.assertEqual(line.sgst_amount, Decimal('14.00'))
        self.assertEqual(line.tax_amount, Decimal('40.00'))
        self.assertEqual(result.cess_amount, Decimal('12.00'))
        self.assertEqual(result.tax_amount, Decimal('40.00'))
        self.assertEqual(result.total_amount, Decimal('140.00'))
        reversed_tax = reverse_snapshotted_tax(
            [
                {
                    'taxable_value': str(line.taxable_value),
                    'cgst_amount': str(line.cgst_amount),
                    'sgst_amount': str(line.sgst_amount),
                    'igst_amount': '0',
                    'cess_amount': str(line.cess_amount),
                    'tax_amount': str(line.tax_amount),
                }
            ]
        )
        self.assertEqual(reversed_tax['cess_amount'], Decimal('12.00'))
        self.assertEqual(reversed_tax['tax_amount'], Decimal('40.00'))

    def test_platform_interstate_independent_of_restaurant(self):
        """Same-state restaurant food uses CGST+SGST; platform fee in other state uses IGST."""
        platform = TaxCategory.objects.create(
            name='Platform Fee Interstate',
            hsn_sac_code='998599',
            applies_to='platform',
            is_active=True,
            is_system=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=platform,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='food',
                    description='Thali',
                    tax_category_id=self.food.id,
                    amount=Decimal('100.00'),
                )
            ],
            platform_fee=Decimal('20.00'),
            as_of=self.now,
            branch_state='Karnataka',
            customer_state='Karnataka',
            platform_state='Maharashtra',
            restaurant_gstin='29REST',
            platform_gstin='27PLAT',
        )
        food = next(line for line in result.lines if line.key == 'food')
        fee = next(line for line in result.lines if line.key == 'fee:platform')
        self.assertFalse(result.is_inter_state)
        self.assertTrue(result.is_platform_inter_state)
        self.assertFalse(food.is_inter_state)
        self.assertEqual(food.cgst_amount, Decimal('2.50'))
        self.assertEqual(food.sgst_amount, Decimal('2.50'))
        self.assertEqual(food.igst_amount, Decimal('0.00'))
        self.assertTrue(fee.is_inter_state)
        self.assertEqual(fee.igst_amount, Decimal('3.60'))
        self.assertEqual(fee.cgst_amount, Decimal('0.00'))
        self.assertEqual(result.restaurant.cgst_amount, Decimal('2.50'))
        self.assertEqual(result.platform.igst_amount, Decimal('3.60'))

    def test_restaurant_funded_discount_reduces_taxable_value(self):
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='food',
                    description='Thali',
                    tax_category_id=self.food.id,
                    amount=Decimal('100.00'),
                )
            ],
            restaurant_funded_discount=Decimal('20.00'),
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
        )
        line = result.lines[0]
        self.assertEqual(line.undiscounted_taxable_value, Decimal('100.00'))
        self.assertEqual(line.taxable_value, Decimal('80.00'))
        self.assertEqual(line.tax_amount, Decimal('4.00'))
        self.assertEqual(line.discount_funded_by, 'restaurant')
        self.assertEqual(result.total_amount, Decimal('84.00'))

    def test_platform_funded_discount_keeps_full_taxable_value(self):
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='food',
                    description='Thali',
                    tax_category_id=self.food.id,
                    amount=Decimal('100.00'),
                )
            ],
            platform_funded_discount=Decimal('20.00'),
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
        )
        line = result.lines[0]
        self.assertEqual(line.undiscounted_taxable_value, Decimal('100.00'))
        self.assertEqual(line.taxable_value, Decimal('100.00'))
        self.assertEqual(line.tax_amount, Decimal('5.00'))
        self.assertEqual(line.discount_funded_by, 'platform')
        self.assertEqual(result.total_amount, Decimal('85.00'))

    def test_mixed_funding_discounts_in_one_order(self):
        result = compute_order_tax(
            lines=[
                TaxableLineInput(
                    key='food',
                    description='Meal',
                    tax_category_id=self.food.id,
                    amount=Decimal('100.00'),
                ),
                TaxableLineInput(
                    key='drink',
                    description='Cola',
                    tax_category_id=self.drink.id,
                    amount=Decimal('100.00'),
                ),
            ],
            restaurant_funded_discount=Decimal('20.00'),
            platform_funded_discount=Decimal('10.00'),
            as_of=self.now,
            branch_state='KA',
            customer_state='KA',
        )
        by_key = {line.key: line for line in result.lines}
        self.assertEqual(by_key['food'].taxable_value, Decimal('90.00'))
        self.assertEqual(by_key['drink'].taxable_value, Decimal('90.00'))
        self.assertEqual(by_key['food'].tax_amount, Decimal('4.50'))
        self.assertEqual(by_key['drink'].tax_amount, Decimal('16.20'))
        self.assertEqual(by_key['food'].platform_discount_share, Decimal('5.00'))
        self.assertEqual(by_key['drink'].platform_discount_share, Decimal('5.00'))
        self.assertEqual(by_key['food'].discount_funded_by, 'mixed')
        self.assertEqual(result.total_amount, Decimal('190.70'))
        self.assertEqual(result.restaurant_funded_discount, Decimal('20.00'))
        self.assertEqual(result.platform_funded_discount, Decimal('10.00'))
