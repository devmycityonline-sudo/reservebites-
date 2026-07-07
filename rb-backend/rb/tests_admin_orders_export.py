from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, Branch, Restaurant, User
from rb.order_models import Order

UserModel = get_user_model()


class AdminOrderExportTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='orders_export_super',
            email='orders_export_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Super Admin',
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='orders_export_area',
            email='orders_export_area@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
            full_name='Pune Area Admin',
            phone='9111111111',
        )
        AreaAdmin.objects.create(user=self.area_admin_user, cities=['Pune'], states=[])
        self.customer = UserModel.objects.create_user(
            username='orders_export_customer',
            email='orders_export_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Test Customer',
            phone='9000000001',
        )
        self.owner_pune = UserModel.objects.create_user(
            username='orders_owner_pune',
            email='orders_owner_pune@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.owner_mumbai = UserModel.objects.create_user(
            username='orders_owner_mumbai',
            email='orders_owner_mumbai@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant_pune = Restaurant.objects.create(
            owner=self.owner_pune,
            name='Pune Kitchen',
            slug='pune-kitchen',
            city='Pune',
            is_active=True,
            approval_status='approved',
        )
        self.branch_pune = Branch.objects.create(
            restaurant=self.restaurant_pune,
            name='Pune Main',
            branch_code='pune-main',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        self.restaurant_mumbai = Restaurant.objects.create(
            owner=self.owner_mumbai,
            name='Mumbai Kitchen',
            slug='mumbai-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
        )
        self.branch_mumbai = Branch.objects.create(
            restaurant=self.restaurant_mumbai,
            name='Mumbai Main',
            branch_code='mumbai-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.order_pune = Order.objects.create(
            order_number='RB-PUNE-00001',
            user=self.customer,
            restaurant=self.restaurant_pune,
            branch=self.branch_pune,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.COMPLETED,
            subtotal='100.00',
            total_amount='105.00',
            tax_amount='5.00',
            payment_method='upi',
            payment_status=Order.PaymentStatus.PAID,
        )
        self.order_mumbai = Order.objects.create(
            order_number='RB-MUM-00001',
            user=self.customer,
            restaurant=self.restaurant_mumbai,
            branch=self.branch_mumbai,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PENDING,
            subtotal='200.00',
            total_amount='210.00',
            tax_amount='10.00',
            payment_method='cash',
            payment_status=Order.PaymentStatus.PENDING,
        )
        self.url = '/api/admin/orders/'

    def _client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(user).access_token}')
        return client

    def test_super_admin_csv_export(self):
        response = self._client_for(self.super_admin).get(self.url, {'export': 'csv'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('text/csv', response['Content-Type'])
        body = response.content.decode('utf-8')
        self.assertIn('RB-PUNE-00001', body)
        self.assertIn('RB-MUM-00001', body)
        self.assertIn('upi', body)

    def test_area_admin_csv_export_is_scoped_to_assigned_area(self):
        response = self._client_for(self.area_admin_user).get(self.url, {'export': 'csv'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.content.decode('utf-8')
        self.assertIn('RB-PUNE-00001', body)
        self.assertNotIn('RB-MUM-00001', body)

    def test_csv_export_respects_status_filter(self):
        response = self._client_for(self.super_admin).get(
            self.url,
            {'export': 'csv', 'status': 'completed'},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.content.decode('utf-8')
        self.assertIn('RB-PUNE-00001', body)
        self.assertNotIn('RB-MUM-00001', body)

    def test_customer_forbidden_from_csv_export(self):
        response = self._client_for(self.customer).get(self.url, {'export': 'csv'})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
