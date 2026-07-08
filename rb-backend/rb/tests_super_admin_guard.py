from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Permission, Role, User


class SuperAdminGuardTests(APITestCase):
    def setUp(self):
        self.super_admin = User.objects.create_user(
            username='primary_super',
            email='primary_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            is_staff=True,
            is_superuser=True,
            is_active=True,
        )
        self.target_user = User.objects.create_user(
            username='target_area',
            email='target_area@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
            is_active=True,
        )
        perm, _ = Permission.objects.get_or_create(
            codename='users.manage',
            defaults={'name': 'Manage Users', 'applicable_panels': ['admin']},
        )
        role, _ = Role.objects.update_or_create(
            slug=User.Role.AREA_ADMIN,
            defaults={'name': User.Role.AREA_ADMIN, 'panel': 'admin'},
        )
        role.permissions.add(perm)

        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}'
        )

    def test_users_admin_role_change_api_is_disabled(self):
        response = self.client.patch(
            f'/api/admin/users/{self.target_user.id}/update/',
            {'role': User.Role.SUPER_ADMIN},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.target_user.refresh_from_db()
        self.assertEqual(self.target_user.role, User.Role.AREA_ADMIN)

    def test_users_admin_self_demote_api_is_disabled(self):
        response = self.client.patch(
            f'/api/admin/users/{self.super_admin.id}/update/',
            {'role': User.Role.AREA_ADMIN},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.super_admin.refresh_from_db()
        self.assertEqual(self.super_admin.role, User.Role.SUPER_ADMIN)

    def test_model_rejects_second_super_admin(self):
        with self.assertRaises(ValidationError):
            self.target_user.role = User.Role.SUPER_ADMIN
            self.target_user.save(update_fields=['role'])
        self.target_user.refresh_from_db()
        self.assertEqual(self.target_user.role, User.Role.AREA_ADMIN)

    def test_sole_super_admin_cannot_suspend_self(self):
        response = self.client.patch(
            f'/api/admin/users/{self.super_admin.id}/update/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['is_active'], 'Sole Super Admin cannot suspend themselves.')
        self.super_admin.refresh_from_db()
        self.assertTrue(self.super_admin.is_active)

    def test_sole_super_admin_cannot_be_deleted(self):
        with self.assertRaises(ValidationError):
            self.super_admin.delete()

    def test_super_admin_can_be_replaced_in_two_steps(self):
        # Step 1: demote existing super admin.
        self.super_admin.role = User.Role.AREA_ADMIN
        self.super_admin.is_superuser = False
        self.super_admin.is_staff = False
        self.super_admin.save(update_fields=['role', 'is_superuser', 'is_staff'])

        # Step 2: promote replacement to super admin.
        self.target_user.role = User.Role.SUPER_ADMIN
        self.target_user.is_superuser = True
        self.target_user.is_staff = True
        self.target_user.save(update_fields=['role', 'is_superuser', 'is_staff'])

        self.super_admin.refresh_from_db()
        self.target_user.refresh_from_db()
        self.assertEqual(self.super_admin.role, User.Role.AREA_ADMIN)
        self.assertEqual(self.target_user.role, User.Role.SUPER_ADMIN)
        self.assertEqual(
            User.objects.filter(role=User.Role.SUPER_ADMIN).count(),
            1,
        )
