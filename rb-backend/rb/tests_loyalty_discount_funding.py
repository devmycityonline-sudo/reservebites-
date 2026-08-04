"""Loyalty discount funding is config-driven (default platform)."""

from decimal import Decimal

from django.test import TestCase

from rb.loyalty_config_services import (
    get_loyalty_discount_funded_by,
    get_loyalty_program_config,
)


class LoyaltyDiscountFundingConfigTests(TestCase):
    def test_default_loyalty_funding_is_platform(self):
        self.assertEqual(get_loyalty_discount_funded_by(), 'platform')
        config = get_loyalty_program_config()
        self.assertEqual(config.discount_funded_by, 'platform')

    def test_config_can_flip_to_restaurant_without_code_change(self):
        config = get_loyalty_program_config()
        config.discount_funded_by = 'restaurant'
        config.save(update_fields=['discount_funded_by', 'updated_at'])
        self.assertEqual(get_loyalty_discount_funded_by(), 'restaurant')
        config.discount_funded_by = 'platform'
        config.save(update_fields=['discount_funded_by', 'updated_at'])
        self.assertEqual(get_loyalty_discount_funded_by(), 'platform')
