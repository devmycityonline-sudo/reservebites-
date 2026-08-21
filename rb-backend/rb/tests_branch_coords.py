"""Branch coordinate helpers and approval guardrails."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.branch_coords import (
    branch_has_usable_geocode_address,
    branch_has_valid_coords,
    branches_missing_coordinates,
    build_branch_geocode_address,
    parse_coords_from_maps_link,
)
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class BranchCoordsHelperTests(APITestCase):
    def test_valid_coords_rejects_null_and_zero(self):
        branch = Branch(latitude=Decimal('23.0225'), longitude=Decimal('72.5714'))
        self.assertTrue(branch_has_valid_coords(branch))
        self.assertFalse(branch_has_valid_coords(Branch(latitude=None, longitude=None)))
        self.assertFalse(branch_has_valid_coords(Branch(latitude=0, longitude=0)))

    def test_build_geocode_address_from_structured_fields(self):
        branch = Branch(
            address_line1='101 SG Highway',
            locality='Satellite',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380015',
        )
        address = build_branch_geocode_address(branch)
        self.assertIn('101 SG Highway', address)
        self.assertIn('Ahmedabad', address)
        self.assertIn('India', address)
        self.assertTrue(branch_has_usable_geocode_address(branch))

    def test_parse_coords_from_maps_link(self):
        coords = parse_coords_from_maps_link('https://www.google.com/maps?q=23.0225,72.5714')
        self.assertEqual(coords, (23.0225, 72.5714))


class AdminApproveRequiresCoordinatesTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='coords-approve-admin',
            email='coords-approve-admin@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            is_active=True,
        )
        self.owner = UserModel.objects.create_user(
            username='coords-owner',
            email='coords-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            is_active=True,
        )
        token = RefreshToken.for_user(self.super_admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='No Pin Cafe',
            approval_status=Restaurant.ApprovalStatus.PENDING,
            is_active=False,
            submitted_at=timezone.now(),
        )
        Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='no-pin-main',
            name='Main Branch',
            address_line1='1 Test Road',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
            is_primary=True,
            is_active=False,
        )

    def test_approval_blocked_without_coordinates(self):
        response = self.client.post(f'/api/admin/restaurants/{self.restaurant.id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('branches_missing_coordinates', response.data)
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.approval_status, Restaurant.ApprovalStatus.PENDING)

    def test_approval_succeeds_when_branch_has_coordinates(self):
        branch = self.restaurant.branches.get()
        branch.latitude = Decimal('23.0225000')
        branch.longitude = Decimal('72.5714000')
        branch.save(update_fields=['latitude', 'longitude'])
        self.assertEqual(branches_missing_coordinates(self.restaurant), [])

        response = self.client.post(f'/api/admin/restaurants/{self.restaurant.id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.approval_status, Restaurant.ApprovalStatus.APPROVED)
