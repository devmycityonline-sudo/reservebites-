"""End-to-end auth verification: JWT lifetimes, refresh blacklist, wrong-role gates."""

from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from rb.models import AreaAdmin, Branch, Permission, Restaurant, RestaurantStaff, Role, User
from rb.order_models import Order

UserModel = get_user_model()


class JwtLifetimeAndRotationTests(APITestCase):
    def setUp(self):
        self.user = UserModel.objects.create_user(
            username='jwt_user',
            email='jwt_user@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.client = APIClient()

    def test_settings_match_hardened_defaults(self):
        self.assertEqual(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'], timedelta(minutes=15))
        self.assertEqual(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'], timedelta(days=30))
        self.assertTrue(settings.SIMPLE_JWT['ROTATE_REFRESH_TOKENS'])
        self.assertTrue(settings.SIMPLE_JWT['BLACKLIST_AFTER_ROTATION'])

    def test_access_token_exp_claim_is_about_15_minutes(self):
        refresh = RefreshToken.for_user(self.user)
        access = refresh.access_token
        lifetime_seconds = int(access['exp']) - int(access['iat'])
        self.assertAlmostEqual(lifetime_seconds, 15 * 60, delta=5)

    def test_refresh_rotation_blacklists_old_refresh_token(self):
        refresh = RefreshToken.for_user(self.user)
        old_refresh = str(refresh)

        first = self.client.post('/api/token/refresh/', {'refresh': old_refresh}, format='json')
        self.assertEqual(first.status_code, status.HTTP_200_OK, first.data)
        self.assertIn('access', first.data)
        self.assertIn('refresh', first.data)
        new_refresh = first.data['refresh']
        self.assertNotEqual(new_refresh, old_refresh)

        reuse_old = self.client.post('/api/token/refresh/', {'refresh': old_refresh}, format='json')
        self.assertEqual(reuse_old.status_code, status.HTTP_401_UNAUTHORIZED, reuse_old.data)

        use_new = self.client.post('/api/token/refresh/', {'refresh': new_refresh}, format='json')
        self.assertEqual(use_new.status_code, status.HTTP_200_OK, use_new.data)

    def test_expired_access_token_is_rejected(self):
        import time

        token = AccessToken.for_user(self.user)
        token.set_exp(lifetime=timedelta(seconds=1))
        access = str(token)
        time.sleep(1.2)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        response = self.client.get('/api/auth/me/')
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))


class WrongRoleAuthorizationTests(APITestCase):
    def setUp(self):
        self.customer = UserModel.objects.create_user(
            username='e2e_customer',
            email='e2e_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.super_admin = UserModel.objects.create_user(
            username='e2e_super',
            email='e2e_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='e2e_area',
            email='e2e_area@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
        )
        AreaAdmin.objects.create(user=self.area_admin_user, cities=['Pune'], states=[])
        perm, _ = Permission.objects.get_or_create(
            codename='users.manage',
            defaults={'name': 'Manage Users', 'applicable_panels': ['admin']},
        )
        role, _ = Role.objects.update_or_create(
            slug=User.Role.AREA_ADMIN,
            defaults={'name': User.Role.AREA_ADMIN, 'panel': 'admin'},
        )
        role.permissions.add(perm)

        self.owner = UserModel.objects.create_user(
            username='e2e_owner',
            email='e2e_owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.area_admin = self.area_admin_user.area_admin_profile
        self.restaurant_pune = Restaurant.objects.create(
            owner=self.owner,
            name='E2E Pune',
            slug='e2e-pune',
            city='Pune',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            assigned_area_admin=self.area_admin,
        )
        self.restaurant_mumbai = Restaurant.objects.create(
            owner=self.owner,
            name='E2E Mumbai',
            slug='e2e-mumbai',
            city='Mumbai',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch_pune = Branch.objects.create(
            restaurant=self.restaurant_pune,
            name='Pune Main',
            branch_code='e2e-pune-main',
            city='Pune',
            is_active=True,
        )
        self.branch_mumbai = Branch.objects.create(
            restaurant=self.restaurant_mumbai,
            name='Mumbai Main',
            branch_code='e2e-mumbai-main',
            city='Mumbai',
            is_active=True,
        )
        self.staff_user = UserModel.objects.create_user(
            username='e2e_staff',
            email='e2e_staff@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant_pune,
            branch=self.branch_pune,
            role=RestaurantStaff.StaffRole.STAFF,
            is_active=True,
        )

        self.customer_token = str(RefreshToken.for_user(self.customer).access_token)
        self.area_token = str(RefreshToken.for_user(self.area_admin_user).access_token)
        self.staff_token = str(RefreshToken.for_user(self.staff_user).access_token)
        self.owner_token = str(RefreshToken.for_user(self.owner).access_token)

    def test_customer_token_rejected_on_admin_users(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.customer_token}')
        response = client.get('/api/admin/users/')
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_area_admin_cannot_update_out_of_area_user(self):
        out_customer = UserModel.objects.create_user(
            username='e2e_out_cust',
            email='e2e_out_cust@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        # Attach an order outside Pune so out-of-scope listing/update applies
        Order.objects.create(
            order_number='RB-E2E-OUT',
            user=out_customer,
            restaurant=self.restaurant_mumbai,
            branch=self.branch_mumbai,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('50.00'),
            total_amount=Decimal('50.00'),
        )
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.area_token}')
        response = client.patch(
            f'/api/admin/users/{out_customer.id}/update/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_token_rejected_on_admin_endpoint(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.staff_token}')
        response = client.get('/api/admin/users/')
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_owner_token_rejected_on_admin_endpoint(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.owner_token}')
        response = client.get('/api/admin/users/')
        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
