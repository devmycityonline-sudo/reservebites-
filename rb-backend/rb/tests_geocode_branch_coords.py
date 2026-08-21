"""Tests for geocode_branch_coords management command."""

from decimal import Decimal
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase

from rb.models import Branch, Restaurant, User
from rb.ola_geocode import GeocodeConfidence, GeocodeResult


class GeocodeBranchCoordsCommandTests(TestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='geocode-owner',
            email='geocode-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        restaurant = Restaurant.objects.create(
            owner=owner,
            name='Geocode Test',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=restaurant,
            branch_code='geocode-test-main',
            name='Main Branch',
            address_line1='101 SG Highway',
            locality='Satellite',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380015',
            is_primary=True,
            is_active=True,
        )

    @patch('rb.management.commands.geocode_branch_coords.geocode_address')
    def test_dry_run_does_not_write_coordinates(self, mock_geocode):
        mock_geocode.return_value = GeocodeResult(
            lat=23.0225,
            lng=72.5714,
            confidence=GeocodeConfidence.HIGH,
            formatted_address='101 SG Highway, Satellite, Ahmedabad, Gujarat 380015, India',
            location_type='ROOFTOP',
            partial_match=False,
            raw_status='ok',
            reason='accepted',
        )
        out = StringIO()
        call_command(
            'geocode_branch_coords',
            limit=1,
            include_inactive=True,
            skip_pincode_lookup=True,
            stdout=out,
        )
        self.branch.refresh_from_db()
        self.assertIsNone(self.branch.latitude)
        self.assertIn('DRY RUN', out.getvalue())
        self.assertIn('would save', out.getvalue())
        self.assertIn('address_quality', out.getvalue())

    @patch('rb.management.commands.geocode_branch_coords.geocode_address')
    def test_placeholder_branch_skips_geocoding_api(self, mock_geocode):
        self.branch.address_line1 = 'name'
        self.branch.pincode = '946194'
        self.branch.save(update_fields=['address_line1', 'pincode'])
        out = StringIO()
        call_command(
            'geocode_branch_coords',
            limit=5,
            include_inactive=True,
            skip_pincode_lookup=True,
            stdout=out,
        )
        mock_geocode.assert_not_called()
        output = out.getvalue()
        self.assertIn('placeholder_skipped', output)
        self.assertIn('SKIPPED — needs real address', output)

    @patch('rb.management.commands.geocode_branch_coords.geocode_address')
    def test_commit_writes_high_confidence_only(self, mock_geocode):
        mock_geocode.return_value = GeocodeResult(
            lat=23.0225,
            lng=72.5714,
            confidence=GeocodeConfidence.HIGH,
            formatted_address='101 SG Highway, Satellite, Ahmedabad, Gujarat 380015, India',
            location_type='ROOFTOP',
            partial_match=False,
            raw_status='ok',
            reason='accepted',
        )
        call_command(
            'geocode_branch_coords',
            commit=True,
            limit=1,
            include_inactive=True,
            skip_pincode_lookup=True,
            stdout=StringIO(),
        )
        self.branch.refresh_from_db()
        self.assertEqual(self.branch.latitude, Decimal('23.0225000'))
        self.assertEqual(self.branch.longitude, Decimal('72.5714000'))

    @patch('rb.management.commands.geocode_branch_coords.geocode_address')
    def test_low_confidence_flagged_not_saved(self, mock_geocode):
        mock_geocode.return_value = GeocodeResult(
            lat=28.6139,
            lng=77.2090,
            confidence=GeocodeConfidence.LOW,
            formatted_address='Delhi, India',
            location_type='APPROXIMATE',
            partial_match=True,
            raw_status='ok',
            reason='city_not_in_result',
        )
        call_command(
            'geocode_branch_coords',
            commit=True,
            limit=1,
            include_inactive=True,
            skip_pincode_lookup=True,
            stdout=StringIO(),
        )
        self.branch.refresh_from_db()
        self.assertIsNone(self.branch.latitude)
