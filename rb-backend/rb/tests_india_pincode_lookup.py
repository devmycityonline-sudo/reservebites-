from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.india_pincode_lookup import (
    canonicalize_indian_state,
    states_match,
    validate_branch_address_geo,
)
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class IndiaPincodeLookupUnitTests(TestCase):
    def test_canonicalize_and_match_states(self):
        self.assertEqual(canonicalize_indian_state('Gujarat'), 'Gujarat')
        self.assertEqual(canonicalize_indian_state('NCT of Delhi'), 'Delhi')
        self.assertTrue(states_match('Himachal Pradesh', 'Himachal Pradesh'))
        self.assertFalse(states_match('Gujarat', 'Himachal Pradesh'))

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_mismatch_rejected_when_lookup_succeeds(self, mock_lookup):
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        errors = validate_branch_address_geo(
            city='Ahmedabad',
            state='Himachal Pradesh',
            pincode='380051',
        )
        self.assertIn('pincode', errors)
        self.assertIn('Gujarat', errors['pincode'])
        self.assertIn('Himachal Pradesh', errors['pincode'])

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_matching_state_accepted(self, mock_lookup):
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        errors = validate_branch_address_geo(
            city='Ahmedabad',
            state='Gujarat',
            pincode='380051',
        )
        self.assertEqual(errors, {})

    @patch('rb.india_pincode_lookup.lookup_india_pincode', return_value=None)
    def test_lookup_unavailable_fails_open_after_format_checks(self, _mock):
        errors = validate_branch_address_geo(
            city='Ahmedabad',
            state='Himachal Pradesh',
            pincode='380051',
        )
        self.assertEqual(errors, {})

    def test_invalid_pincode_format_rejected_without_lookup(self):
        errors = validate_branch_address_geo(
            city='Ahmedabad',
            state='Gujarat',
            pincode='38',
        )
        self.assertIn('pincode', errors)


class OwnerBranchAddressGeoApiTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='branch-geo-owner',
            email='branch-geo@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Geo Rest',
            slug='geo-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = f'/api/restaurants/my/{self.restaurant.id}/branches/'

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_create_rejects_state_pincode_mismatch(self, mock_lookup):
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        response = self.client.post(
            self.url,
            {
                'name': 'Main',
                'address_line1': 'CG Road',
                'locality': 'Navrangpura',
                'city': 'Ahmedabad',
                'state': 'Himachal Pradesh',
                'pincode': '380051',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errors = response.data.get('errors') or response.data
        self.assertIn('pincode', str(errors).lower() + str(errors))
        self.assertEqual(Branch.objects.count(), 0)

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_create_accepts_matching_state(self, mock_lookup):
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        response = self.client.post(
            self.url,
            {
                'name': 'Main',
                'address_line1': 'CG Road',
                'locality': 'Navrangpura',
                'city': 'Ahmedabad',
                'state': 'Gujarat',
                'pincode': '380051',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Branch.objects.count(), 1)

    @patch('rb.india_pincode_lookup.lookup_india_pincode', return_value=None)
    def test_create_allowed_when_lookup_unavailable(self, _mock):
        response = self.client.post(
            self.url,
            {
                'name': 'Fallback Branch',
                'address_line1': 'Somewhere',
                'locality': 'Satellite',
                'city': 'Ahmedabad',
                'state': 'Himachal Pradesh',
                'pincode': '380051',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    @patch('rb.india_pincode_lookup.lookup_india_pincode', return_value=None)
    def test_create_rejects_blank_locality(self, _mock):
        response = self.client.post(
            self.url,
            {
                'name': 'No Locality',
                'address_line1': 'CG Road',
                'locality': '   ',
                'city': 'Ahmedabad',
                'state': 'Gujarat',
                'pincode': '380051',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('locality', str(response.data).lower())
        self.assertIn('area / locality is required', str(response.data).lower())
        self.assertEqual(Branch.objects.count(), 0)

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_patch_address_rejects_mismatch(self, mock_lookup):
        branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='geo-main',
            name='Main',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380051',
            is_active=True,
        )
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        response = self.client.patch(
            f'{self.url}{branch.id}/',
            {'state': 'Himachal Pradesh', 'pincode': '380051', 'city': 'Ahmedabad'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        branch.refresh_from_db()
        self.assertEqual(branch.state, 'Gujarat')

    @patch('rb.india_pincode_lookup.lookup_india_pincode', return_value=None)
    def test_create_rejects_garbage_phone(self, _mock):
        response = self.client.post(
            self.url,
            {
                'name': 'Phone Bad',
                'phone': 'sdggfg5656',
                'locality': 'Satellite',
                'city': 'Ahmedabad',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', str(response.data).lower())

    @patch('rb.india_pincode_lookup.lookup_india_pincode', return_value=None)
    def test_create_accepts_blank_or_valid_phone(self, _mock):
        blank = self.client.post(
            self.url,
            {
                'name': 'No Phone',
                'phone': '',
                'locality': 'Satellite',
                'city': 'Ahmedabad',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(blank.status_code, status.HTTP_201_CREATED, blank.data)

        ok = self.client.post(
            self.url,
            {
                'name': 'Valid Phone',
                'phone': '9876543210',
                'locality': 'Satellite',
                'city': 'Ahmedabad',
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED, ok.data)
        self.assertEqual(ok.data['data']['phone'], '9876543210')

    @patch('rb.india_pincode_lookup.lookup_india_pincode')
    def test_legacy_mismatched_branch_allows_unrelated_patch(self, mock_lookup):
        """Existing garbage city/state/pin must not block hours/name-only edits (grandfather)."""
        branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='geo-legacy',
            name='Legacy Bad Address',
            city='Ahmedabad',
            state='Himachal Pradesh',
            pincode='380051',
            is_active=True,
        )
        mock_lookup.return_value = {'city': 'Ahmedabad', 'state': 'Gujarat', 'pincode': '380051'}
        response = self.client.patch(
            f'{self.url}{branch.id}/',
            {'name': 'Renamed Without Touching Address'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        mock_lookup.assert_not_called()
        branch.refresh_from_db()
        self.assertEqual(branch.name, 'Renamed Without Touching Address')
        # Legacy mismatch preserved until an address field is edited.
        self.assertEqual(branch.state, 'Himachal Pradesh')
        self.assertEqual(branch.pincode, '380051')
