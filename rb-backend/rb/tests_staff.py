from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, RestaurantStaff, User

UserModel = get_user_model()


class StaffManagementTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='staff-owner',
            email='staff-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Staff Owner',
        )
        self.other_owner = UserModel.objects.create_user(
            username='other-owner',
            email='other-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Staff Test Place',
            slug='staff-test-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='staff-branch',
            name='Main',
            city='Bengaluru',
            is_active=True,
        )
        owner_token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        self.base_url = f'/api/restaurants/my/{self.restaurant.id}/staff/'

    def test_owner_creates_staff_member(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'floor_staff',
                'password': 'Password123!',
                'name': 'Floor Staff',
                'branch_id': self.branch.id,
                'role': 'kitchen',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['username'], 'floor_staff')
        self.assertEqual(response.data['data']['role'], 'kitchen')
        self.assertTrue(response.data['data']['permissions']['kds'])
        self.assertTrue(
            RestaurantStaff.objects.filter(restaurant=self.restaurant, user__username='floor_staff').exists()
        )

    def test_staff_password_weak_rejected(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'weak_pw_staff',
                'password': 'abc12345',
                'name': 'Weak Password Staff',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(
            RestaurantStaff.objects.filter(user__username='weak_pw_staff').exists()
        )

    def test_staff_create_duplicate_email_returns_400(self):
        first = self.client.post(
            self.base_url,
            {
                'username': 'staff_email_a',
                'password': 'Password123!',
                'name': 'Staff Email A',
                'email': 'shared.staff@example.com',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)

        second = self.client.post(
            self.base_url,
            {
                'username': 'staff_email_b',
                'password': 'Password123!',
                'name': 'Staff Email B',
                'email': 'shared.staff@example.com',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotEqual(second.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertFalse(
            RestaurantStaff.objects.filter(user__username='staff_email_b').exists()
        )

    def test_owner_can_create_multiple_staff_without_email(self):
        for username in ('staff_no_email_a', 'staff_no_email_b'):
            response = self.client.post(
                self.base_url,
                {
                    'username': username,
                    'password': 'Password123!',
                    'name': username.replace('_', ' ').title(),
                    'branch_id': self.branch.id,
                    'role': 'waiter',
                },
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
            self.assertIsNone(
                UserModel.objects.get(username=username).email,
            )

    def test_create_rejects_custom_permissions_payload(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'custom_perm_staff',
                'password': 'Password123!',
                'name': 'Custom Perms',
                'branch_id': self.branch.id,
                'permissions': {
                    'orders': True,
                    'menu': False,
                    'tables': False,
                    'reservations': False,
                    'takeaway': False,
                    'pos': True,
                    'kds': True,
                    'inventory': False,
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(
            RestaurantStaff.objects.filter(user__username='custom_perm_staff').exists()
        )

    def test_create_with_role_ignores_mismatched_client_permissions(self):
        """When role is set, mismatched permissions are rejected (not trusted)."""
        response = self.client.post(
            self.base_url,
            {
                'username': 'role_mismatch',
                'password': 'Password123!',
                'name': 'Mismatch',
                'branch_id': self.branch.id,
                'role': 'waiter',
                'permissions': {
                    'orders': False,
                    'menu': False,
                    'tables': False,
                    'reservations': False,
                    'takeaway': False,
                    'pos': True,
                    'kds': False,
                    'inventory': False,
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_derives_permissions_from_role(self):
        for access_role, must_have in (
            ('waiter', ('orders', 'tables')),
            ('manager', ('orders', 'menu', 'pos', 'inventory')),
            ('kitchen', ('kds', 'menu', 'takeaway', 'inventory')),
            ('pos_manager', ('pos', 'menu', 'tables', 'orders')),
        ):
            with self.subTest(role=access_role):
                username = f'role_{access_role}'
                response = self.client.post(
                    self.base_url,
                    {
                        'username': username,
                        'password': 'Password123!',
                        'name': access_role,
                        'branch_id': self.branch.id,
                        'role': access_role,
                    },
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
                self.assertEqual(response.data['data']['role'], access_role)
                perms = response.data['data']['permissions']
                for key in must_have:
                    self.assertTrue(perms[key], msg=f'{access_role} missing {key}')
                staff = RestaurantStaff.objects.get(user__username=username)
                self.assertEqual(staff.get_permissions(), perms)

    def test_non_owner_cannot_list_staff(self):
        other_token = RefreshToken.for_user(self.other_owner)
        other_client = APIClient()
        other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = other_client.get(self.base_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_takeaway_permission_denied_queue(self):
        staff_user = UserModel.objects.create_user(
            username='no_takeaway_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Takeaway',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_token = RefreshToken.for_user(staff_user)
        staff_client = APIClient()
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway/queue/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_login_returns_permissions(self):
        staff_user = UserModel.objects.create_user(
            username='login_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Login Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'takeaway': True, 'menu': True},
            is_active=True,
        )
        response = self.client.post(
            '/api/auth/login/staff/',
            {
                'username': 'login_staff',
                'password': 'password123',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        payload = response.data['data']
        self.assertEqual(payload['role'], 'staff')
        self.assertEqual(payload['username'], 'login_staff')
        self.assertEqual(payload['name'], 'Login Staff')
        self.assertEqual(payload['user_id'], staff_user.id)
        self.assertTrue(payload['permissions']['takeaway'])
        self.assertEqual(payload['restaurant_name'], self.restaurant.name)
        self.assertEqual(payload['restaurant_slug'], self.restaurant.slug)
        self.assertEqual(payload['branch_code'], self.branch.branch_code)
        self.assertIn('saas_access', payload)
        self.assertIn('live_ops_allowed', payload['saas_access'])

    def test_staff_login_info_public(self):
        response = self.client.get(
            f'/api/auth/staff-login-info/{self.restaurant.slug}/{self.branch.branch_code}/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['restaurant_name'], self.restaurant.name)

    def test_staff_login_info_not_found(self):
        response = self.client.get('/api/auth/staff-login-info/fake-restaurant/fake-branch/')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_owner_can_reactivate_staff_member(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'reactivate_staff',
                'password': 'Password123!',
                'name': 'Reactivate Staff',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        staff_id = create_response.data['data']['id']

        deactivate_response = self.client.delete(f'{self.base_url}{staff_id}/')
        self.assertEqual(deactivate_response.status_code, status.HTTP_200_OK)

        staff = RestaurantStaff.objects.get(pk=staff_id)
        self.assertFalse(staff.is_active)
        self.assertFalse(staff.user.is_active)

        reactivate_response = self.client.patch(
            f'{self.base_url}{staff_id}/',
            {'is_active': True},
            format='json',
        )
        self.assertEqual(reactivate_response.status_code, status.HTTP_200_OK)
        self.assertTrue(reactivate_response.data['data']['is_active'])

        staff.refresh_from_db()
        staff.user.refresh_from_db()
        self.assertTrue(staff.is_active)
        self.assertTrue(staff.user.is_active)

        login_response = self.client.post(
            '/api/auth/login/staff/',
            {
                'username': 'reactivate_staff',
                'password': 'Password123!',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)

    def test_owner_can_update_staff_member(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'edit_staff',
                'password': 'Password123!',
                'name': 'Edit Staff',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        staff_id = create_response.data['data']['id']

        update_response = self.client.patch(
            f'{self.base_url}{staff_id}/',
            {
                'name': 'Updated Staff Name',
                'role': 'kitchen',
            },
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data['data']['name'], 'Updated Staff Name')
        self.assertEqual(update_response.data['data']['role'], 'kitchen')
        self.assertTrue(update_response.data['data']['permissions']['menu'])
        self.assertTrue(update_response.data['data']['permissions']['kds'])
        self.assertEqual(update_response.data['data']['branch'], self.branch.id)

    def test_update_rejects_custom_permissions_payload(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'edit_custom_block',
                'password': 'Password123!',
                'name': 'Edit Custom',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        staff_id = create_response.data['data']['id']
        update_response = self.client.patch(
            f'{self.base_url}{staff_id}/',
            {
                'permissions': {
                    'orders': True,
                    'menu': False,
                    'tables': False,
                    'reservations': False,
                    'takeaway': False,
                    'pos': True,
                    'kds': False,
                    'inventory': False,
                },
            },
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_owner_cannot_create_staff_without_branch(self):
        response = self.client.post(
            self.base_url,
            {
                'username': 'no_branch_staff',
                'password': 'Password123!',
                'name': 'No Branch Staff',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('branch_id', response.data.get('errors', {}))

    def test_all_branches_staff_login_returns_session_branch_and_flag(self):
        staff_user = UserModel.objects.create_user(
            username='all_branch_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='All Branch Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=None,
            permissions={'menu': True, 'tables': True, 'takeaway': True, 'kds': True},
            is_active=True,
        )
        anon = APIClient()
        response = anon.post(
            '/api/auth/login/staff/',
            {
                'username': 'all_branch_staff',
                'password': 'password123',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['data']
        self.assertTrue(payload['has_all_branches'])
        self.assertEqual(payload['branch_id'], self.branch.id)
        self.assertEqual(payload['branch_code'], self.branch.branch_code)

    def test_staff_can_list_branches_when_all_branches(self):
        staff_user = UserModel.objects.create_user(
            username='branch_list_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Branch List Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=None,
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get('/api/staff/branches/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']), 1)
        self.assertEqual(response.data['data'][0]['id'], self.branch.id)

    def test_single_branch_staff_lists_only_assigned_branch(self):
        branch_two = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='staff-branch-2',
            name='Second',
            city='Bengaluru',
            is_active=True,
        )
        staff_user = UserModel.objects.create_user(
            username='single_branch_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Single Branch Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get('/api/staff/branches/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']), 1)
        self.assertEqual(response.data['data'][0]['id'], self.branch.id)
        self.assertNotEqual(response.data['data'][0]['id'], branch_two.id)

    def test_staff_dashboard_returns_modules_and_context(self):
        staff_user = UserModel.objects.create_user(
            username='dashboard_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Dashboard Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={
                'kds': True,
                'menu': True,
                'tables': True,
                'reservations': True,
                'takeaway': True,
                'orders': True,
                'inventory': True,
                'pos': True,
            },
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get('/api/staff/dashboard/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['data']
        self.assertEqual(payload['staff']['name'], 'Dashboard Staff')
        self.assertEqual(payload['restaurant']['slug'], self.restaurant.slug)
        self.assertEqual(payload['branch']['id'], self.branch.id)
        self.assertFalse(payload['has_all_branches'])
        self.assertEqual(payload['allowed_modules_count'], 8)
        self.assertEqual(len(payload['modules']), 8)
        self.assertTrue(all(module['enabled'] for module in payload['modules']))
        self.assertTrue(all(module.get('icon') for module in payload['modules']))
        kds_module = next(module for module in payload['modules'] if module['key'] == 'kds')
        self.assertEqual(kds_module['icon'], '/media/staff_modules/audio-lines.svg')
        pos_module = next(module for module in payload['modules'] if module['key'] == 'pos')
        self.assertEqual(pos_module['icon'], '/media/staff_modules/monitor.svg')
        self.assertNotIn('127.0.0.1', kds_module['icon'])
        self.assertIn('saas_access', payload)
        self.assertIn('live_ops_allowed', payload)

    def test_staff_dashboard_blocks_live_ops_modules_when_past_due(self):
        from rb.saas_billing_services import create_trial_subscription

        staff_user = UserModel.objects.create_user(
            username='past_due_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Past Due Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'kds': True, 'pos': True, 'menu': True},
            is_active=True,
        )
        sub = create_trial_subscription(self.restaurant)
        sub.status = 'past_due'
        sub.save(update_fields=['status', 'updated_at'])

        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get('/api/staff/dashboard/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['data']
        self.assertFalse(payload['live_ops_allowed'])
        pos_module = next(module for module in payload['modules'] if module['key'] == 'pos')
        kds_module = next(module for module in payload['modules'] if module['key'] == 'kds')
        menu_module = next(module for module in payload['modules'] if module['key'] == 'menu')
        self.assertFalse(pos_module['enabled'])
        self.assertTrue(pos_module['blocked_by_plan'])
        self.assertFalse(kds_module['enabled'])
        self.assertTrue(menu_module['enabled'])

        access_response = staff_client.get('/api/staff/saas-access/')
        self.assertEqual(access_response.status_code, status.HTTP_200_OK)
        self.assertFalse(access_response.data['data']['live_ops_allowed'])

    def test_staff_dashboard_rejects_invalid_branch_id(self):
        staff_user = UserModel.objects.create_user(
            username='dashboard_branch_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Branch Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get('/api/staff/dashboard/?branch_id=99999')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_menu_permission_denied_menu_list(self):
        staff_user = UserModel.objects.create_user(
            username='no_menu_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Menu',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'tables': True, 'kds': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(f'/api/menu/branches/{self.branch.id}/items/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_tables_permission_denied_table_list(self):
        staff_user = UserModel.objects.create_user(
            username='no_tables_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Tables',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True, 'kds': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_reset_staff_password(self):
        create_response = self.client.post(
            self.base_url,
            {
                'username': 'reset_pw_staff',
                'password': 'Password123!',
                'name': 'Reset PW Staff',
                'branch_id': self.branch.id,
                'role': 'waiter',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        staff_id = create_response.data['data']['id']

        response = self.client.post(
            f'{self.base_url}{staff_id}/reset-password/',
            {'new_password': 'Newpassword99!'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        staff_user = UserModel.objects.get(username='reset_pw_staff')
        self.assertTrue(staff_user.check_password('Newpassword99!'))

    def test_staff_with_orders_permission_can_list_branch_orders(self):
        staff_user = UserModel.objects.create_user(
            username='orders_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Orders Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'orders': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/staff-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data['data'])

    def test_staff_orders_service_type_and_active_filters(self):
        from decimal import Decimal
        from unittest.mock import patch

        from rb.order_models import Order

        customer = UserModel.objects.create_user(
            username='orders_filter_customer',
            password='password123',
            role=User.Role.CUSTOMER,
            full_name='Filter Customer',
        )
        dine_in = Order.objects.create(
            order_number='SF-DINE-1',
            user=customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            status=Order.Status.PREPARING,
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.POS,
            subtotal=Decimal('100.00'),
            total_amount=Decimal('100.00'),
            table_number='T1',
            idempotency_key='sf-dine-1',
        )
        takeaway = Order.objects.create(
            order_number='SF-TAKE-1',
            user=customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PREPARING,
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.POS,
            subtotal=Decimal('80.00'),
            total_amount=Decimal('80.00'),
            idempotency_key='sf-take-1',
        )
        completed = Order.objects.create(
            order_number='SF-DONE-1',
            user=customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            status=Order.Status.COMPLETED,
            payment_status=Order.PaymentStatus.PAID,
            order_source=Order.OrderSource.POS,
            subtotal=Decimal('90.00'),
            total_amount=Decimal('90.00'),
            table_number='T2',
            idempotency_key='sf-done-1',
        )

        url = f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/staff-orders/'

        with patch(
            'rb.restaurant_permissions._live_ops_allowed_for_restaurant_id',
            return_value=True,
        ):
            dine_only = self.client.get(url, {'service_type': 'dine_in'})
            self.assertEqual(dine_only.status_code, status.HTTP_200_OK)
            dine_ids = {row['id'] for row in dine_only.data['data']['results']}
            self.assertIn(dine_in.id, dine_ids)
            self.assertIn(completed.id, dine_ids)
            self.assertNotIn(takeaway.id, dine_ids)

            active = self.client.get(url, {'service_type': 'dine_in', 'active': '1'})
            self.assertEqual(active.status_code, status.HTTP_200_OK)
            active_ids = {row['id'] for row in active.data['data']['results']}
            self.assertIn(dine_in.id, active_ids)
            self.assertNotIn(completed.id, active_ids)
            self.assertNotIn(takeaway.id, active_ids)

    def test_staff_without_orders_permission_denied_branch_orders(self):
        staff_user = UserModel.objects.create_user(
            username='no_orders_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Orders',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/staff-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_with_takeaway_permission_can_list_drive_through_queue(self):
        staff_user = UserModel.objects.create_user(
            username='dt_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Drive Through Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'takeaway': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/drive-through/queue/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_staff_without_takeaway_permission_denied_drive_through_queue(self):
        staff_user = UserModel.objects.create_user(
            username='no_dt_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Drive Through',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/drive-through/queue/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_orders_permission_denied_delivery_orders(self):
        staff_user = UserModel.objects.create_user(
            username='no_delivery_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Delivery',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/delivery-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_without_orders_permission_denied_live_orders(self):
        staff_user = UserModel.objects.create_user(
            username='no_live_orders_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='No Live Orders',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'menu': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/live-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_with_orders_permission_can_list_delivery_orders(self):
        staff_user = UserModel.objects.create_user(
            username='delivery_orders_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Delivery Orders Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'orders': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/delivery-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data['data'])

    def test_staff_with_orders_permission_can_list_live_orders(self):
        staff_user = UserModel.objects.create_user(
            username='live_orders_staff',
            password='password123',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Live Orders Staff',
        )
        RestaurantStaff.objects.create(
            user=staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'orders': True},
            is_active=True,
        )
        staff_client = APIClient()
        staff_token = RefreshToken.for_user(staff_user)
        staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')
        response = staff_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/live-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

    def test_owner_can_list_delivery_orders_without_staff_permissions(self):
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/delivery-orders/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
