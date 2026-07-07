"""ADM-APP-05: area-admin scoping on admin list views."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, Branch, Permission, Restaurant, Role, User
from rb.order_models import Order
from rb.platform_models import PlatformCoupon, SupportTicket

UserModel = get_user_model()


class AdminAreaScopeTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='scope_super',
            email='scope_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='scope_area',
            email='scope_area@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
        )
        self.area_admin = AreaAdmin.objects.create(
            user=self.area_admin_user,
            cities=['Pune'],
            states=[],
        )
        self.customer_in = UserModel.objects.create_user(
            username='scope_customer_in',
            email='scope_customer_in@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='In Area Customer',
        )
        self.customer_out = UserModel.objects.create_user(
            username='scope_customer_out',
            email='scope_customer_out@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Out Area Customer',
        )
        owner = UserModel.objects.create_user(
            username='scope_owner',
            email='scope_owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant_in = Restaurant.objects.create(
            owner=owner,
            name='Pune Kitchen',
            slug='pune-kitchen',
            city='Pune',
            state='Maharashtra',
            is_active=True,
            approval_status='approved',
            assigned_area_admin=self.area_admin,
        )
        self.restaurant_out = Restaurant.objects.create(
            owner=owner,
            name='Mumbai Kitchen',
            slug='mumbai-kitchen',
            city='Mumbai',
            state='Maharashtra',
            is_active=True,
            approval_status='approved',
        )
        self.branch_in = Branch.objects.create(
            restaurant=self.restaurant_in,
            name='Pune Main',
            branch_code='pune-main',
            city='Pune',
            is_active=True,
        )
        self.branch_out = Branch.objects.create(
            restaurant=self.restaurant_out,
            name='Mumbai Main',
            branch_code='mumbai-main',
            city='Mumbai',
            is_active=True,
        )
        Order.objects.create(
            order_number='RB-SCOPE-IN',
            user=self.customer_in,
            restaurant=self.restaurant_in,
            branch=self.branch_in,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('100.00'),
            total_amount=Decimal('100.00'),
        )
        Order.objects.create(
            order_number='RB-SCOPE-OUT',
            user=self.customer_out,
            restaurant=self.restaurant_out,
            branch=self.branch_out,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('100.00'),
            total_amount=Decimal('100.00'),
        )
        self.ticket_in = SupportTicket.objects.create(
            user=self.customer_in,
            subject='In-area ticket',
            assigned_to=self.area_admin_user,
        )
        SupportTicket.objects.create(
            user=self.customer_in,
            subject='In-area unassigned ticket',
        )
        SupportTicket.objects.create(
            user=self.customer_out,
            subject='Out-area ticket',
        )
        now = timezone.now()
        PlatformCoupon.objects.create(
            code='PUNE10',
            discount_type=PlatformCoupon.DiscountType.PERCENT,
            discount_value=Decimal('10'),
            valid_from=now,
            restaurant=self.restaurant_in,
        )
        PlatformCoupon.objects.create(
            code='GLOBAL20',
            discount_type=PlatformCoupon.DiscountType.PERCENT,
            discount_value=Decimal('20'),
            valid_from=now,
            restaurant=None,
        )

        support_perm, _ = Permission.objects.get_or_create(
            codename='support.manage',
            defaults={'name': 'Manage Support', 'applicable_panels': ['admin']},
        )
        marketing_perm, _ = Permission.objects.get_or_create(
            codename='marketing.manage',
            defaults={'name': 'Manage Marketing', 'applicable_panels': ['admin']},
        )
        users_manage_perm, _ = Permission.objects.get_or_create(
            codename='users.manage',
            defaults={'name': 'Manage Users', 'applicable_panels': ['admin']},
        )
        area_role, _ = Role.objects.update_or_create(
            slug=User.Role.AREA_ADMIN,
            defaults={'name': User.Role.AREA_ADMIN, 'panel': 'admin'},
        )
        area_role.permissions.set([support_perm, marketing_perm, users_manage_perm])

        token = RefreshToken.for_user(self.area_admin_user)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_area_admin_users_list_scoped_to_in_area_customers(self):
        response = self.client.get('/api/admin/users/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        emails = {row['email'] for row in response.data['results']}
        self.assertIn(self.customer_in.email, emails)
        self.assertNotIn(self.customer_out.email, emails)

    def test_area_admin_cannot_update_out_of_area_user(self):
        response = self.client.patch(
            f'/api/admin/users/{self.customer_out.id}/update/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_area_admin_support_tickets_only_assigned_to_self(self):
        response = self.client.get('/api/admin/support/tickets/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        subjects = {row['subject'] for row in response.data['results']}
        self.assertIn('In-area ticket', subjects)
        self.assertNotIn('In-area unassigned ticket', subjects)
        self.assertNotIn('Out-area ticket', subjects)

    def test_super_admin_support_tickets_unaffected(self):
        super_client = APIClient()
        super_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}',
        )
        response = super_client.get('/api/admin/support/tickets/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        subjects = {row['subject'] for row in response.data['results']}
        self.assertIn('In-area ticket', subjects)
        self.assertIn('Out-area ticket', subjects)

    def test_area_admin_coupons_exclude_platform_wide_and_other_restaurants(self):
        response = self.client.get('/api/admin/marketing/coupons/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data['results']}
        self.assertIn('PUNE10', codes)
        self.assertNotIn('GLOBAL20', codes)
