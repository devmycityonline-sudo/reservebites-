"""POS Manager role: POS register preset (menu/tables/orders + pos) and API enforcement."""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.device_provisioning_services import provision_new_branch
from rb.models import Branch, Restaurant, RestaurantStaff
from rb.platform_models import PlatformSettings
from rb.restaurant_permissions import staff_has_module_for_branch, user_is_floor_manager
from rb.staff_role_presets import ROLE_PRESETS, derive_staff_role

User = get_user_model()


class PosManagerRoleTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = User.objects.create_user(
            username='pos_mgr_owner',
            email='pos_mgr_owner@example.com',
            password='Password123!',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='POS Mgr Kitchen',
            slug='pos-mgr-kitchen',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='PM01',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=2)
        self.client.force_authenticate(user=self.owner)
        self.base_url = f'/api/restaurants/my/{self.restaurant.id}/staff/'

    def test_create_pos_manager_defaults_to_pos_register_permissions(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'pos_only_staff',
                'password': 'Password123!',
                'name': 'POS Only',
                'branch_id': self.branch.id,
                'role': 'pos_manager',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        staff = RestaurantStaff.objects.get(user__username='pos_only_staff')
        self.assertEqual(staff.role, RestaurantStaff.StaffRole.POS_MANAGER)
        perms = staff.get_permissions()
        for key in ('pos', 'menu', 'tables', 'orders'):
            self.assertTrue(perms[key], msg=f'{key} should be on for POS Manager')
        for key in ('reservations', 'takeaway', 'kds', 'inventory'):
            self.assertFalse(perms[key], msg=f'{key} should be off for POS Manager')

    def test_create_staff_with_pos_manager_permission_payload_succeeds(self):
        """Exact POS Manager permission set (legacy clients) still maps to pos_manager."""
        response = self.client.post(
            self.base_url,
            {
                'username': 'pos_toggle_only',
                'password': 'Password123!',
                'name': 'POS Toggle',
                'branch_id': self.branch.id,
                'permissions': dict(ROLE_PRESETS['pos_manager']),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data['data']['role'], 'pos_manager')
        self.assertTrue(response.data['data']['permissions']['pos'])
        self.assertTrue(response.data['data']['permissions']['orders'])
        self.assertTrue(response.data['data']['permissions']['menu'])
        self.assertTrue(response.data['data']['permissions']['tables'])

    def test_create_staff_rejects_zero_permissions_but_not_pos_only(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'no_modules',
                'password': 'Password123!',
                'name': 'None',
                'branch_id': self.branch.id,
                'permissions': {key: False for key in RestaurantStaff.DEFAULT_PERMISSIONS},
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errors = response.data.get('errors', {})
        self.assertTrue('role' in errors or 'permissions' in errors)

    def test_existing_presets_still_create(self):
        for role_key, username in (
            ('waiter', 'waiter_ok'),
            ('manager', 'manager_ok'),
            ('kitchen', 'kitchen_ok'),
        ):
            response = self.client.post(
                self.base_url,
                {
                    'username': username,
                    'password': 'Password123!',
                    'name': role_key.title(),
                    'branch_id': self.branch.id,
                    'permissions': ROLE_PRESETS[role_key],
                },
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_existing_presets_still_derive_correct_roles(self):
        self.assertEqual(derive_staff_role(ROLE_PRESETS['waiter']), RestaurantStaff.StaffRole.STAFF)
        self.assertEqual(derive_staff_role(ROLE_PRESETS['manager']), RestaurantStaff.StaffRole.MANAGER)
        self.assertEqual(derive_staff_role(ROLE_PRESETS['kitchen']), RestaurantStaff.StaffRole.KITCHEN)
        self.assertEqual(
            derive_staff_role(ROLE_PRESETS['pos_manager']),
            RestaurantStaff.StaffRole.POS_MANAGER,
        )

    def test_pos_manager_can_load_floor_plan_menu_and_orders(self):
        """POS Manager may call the bootstrap APIs the POS page needs (200, not 403)."""
        staff_user = User.objects.create_user(
            username='pos_mgr_user',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='POS Manager User',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.POS_MANAGER,
            permissions=ROLE_PRESETS['pos_manager'],
            is_active=True,
        )
        staff_client = APIClient()
        token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        for module in ('pos', 'menu', 'tables', 'orders'):
            self.assertTrue(
                staff_has_module_for_branch(staff_user, self.restaurant.id, self.branch.id, module),
                msg=f'{module} must be allowed for POS Manager',
            )
        for module in ('kds', 'reservations', 'takeaway', 'inventory'):
            self.assertFalse(
                staff_has_module_for_branch(staff_user, self.restaurant.id, self.branch.id, module),
                msg=f'{module} must stay denied for POS Manager',
            )
        self.assertFalse(
            user_is_floor_manager(staff_user, self.restaurant.id, self.branch.id),
            msg='POS Manager must not count as floor manager',
        )

        with patch(
            'rb.saas_billing_services.restaurant_saas_live_ops_allowed',
            return_value=True,
        ):
            from rb.pos_services import assert_pos_branch_access

            assert_pos_branch_access(staff_user, self.branch)

            menu = staff_client.get(f'/api/menu/branches/{self.branch.id}/categories/')
            self.assertEqual(menu.status_code, status.HTTP_200_OK, menu.data)

            tables = staff_client.get(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
            )
            self.assertEqual(tables.status_code, status.HTTP_200_OK, tables.data)

            orders = staff_client.get(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/staff-orders/'
            )
            self.assertEqual(orders.status_code, status.HTTP_200_OK, orders.data)

    def test_pos_manager_requires_pin_like_other_pos_staff(self):
        """PIN gate is permission-flag based (pos=True), same as Waiter/Manager with POS."""
        from rb.pos_pin_services import PosPinError, verify_pos_pin

        staff_user = User.objects.create_user(
            username='pos_pin_user',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.POS_MANAGER,
            permissions=ROLE_PRESETS['pos_manager'],
            is_active=True,
        )
        with self.assertRaises(PosPinError) as ctx:
            verify_pos_pin(
                staff_user=staff_user,
                branch=self.branch,
                pin='1234',
                session_id='s1',
                request=None,
            )
        self.assertEqual(ctx.exception.code, 'pin_not_set')
