"""Address quality pre-checks for branch geocoding backfill."""

from django.test import TestCase

from rb.branch_coords import (
    AddressQuality,
    assess_branch_address_quality,
    is_city_only_address,
    street_line_is_placeholder,
)
from rb.models import Branch


class BranchAddressQualityTests(TestCase):
    def _branch(self, **kwargs) -> Branch:
        defaults = {
            'address_line1': '',
            'address_line2': '',
            'locality': '',
            'city': 'Ahmedabad',
            'state': 'Gujarat',
            'pincode': '',
        }
        defaults.update(kwargs)
        return Branch(**defaults)

    def test_placeholder_tokens_skipped(self):
        for street in ('name', 'hdj', 'asdf', 'add 1', 'M'):
            is_junk, _ = street_line_is_placeholder(street)
            self.assertTrue(is_junk, street)

    def test_real_street_passes_placeholder_check(self):
        is_junk, _ = street_line_is_placeholder('123, SG Highway')
        self.assertFalse(is_junk)

    def test_invalid_pincode_format_skipped(self):
        branch = self._branch(address_line1='nikol', pincode='946194')
        assessment = assess_branch_address_quality(branch, verify_pincode_lookup=False)
        self.assertEqual(assessment.quality, AddressQuality.PLACEHOLDER_SKIPPED)
        self.assertIn('pincode_first_digit_out_of_range', assessment.reasons)

    def test_city_only_when_no_street(self):
        branch = self._branch(city='Ahmedabad')
        self.assertTrue(is_city_only_address(branch))
        assessment = assess_branch_address_quality(branch, verify_pincode_lookup=False)
        self.assertEqual(assessment.quality, AddressQuality.CITY_ONLY)

    def test_ok_for_street_level_address(self):
        branch = self._branch(address_line1='123, SG Highway', pincode='380015')
        assessment = assess_branch_address_quality(branch, verify_pincode_lookup=False)
        self.assertEqual(assessment.quality, AddressQuality.OK)
