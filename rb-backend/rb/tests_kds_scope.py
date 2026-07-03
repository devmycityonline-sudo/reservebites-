"""KDS queue scope: dine-in, delivery, and takeaway kitchen-prep orders for a branch."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, RestaurantStaff, User
from rb.order_models import Order

UserModel = get_user_model()


class KdsQueueScopeTests(APITestCase):
    """Staff KDS shows dine-in, delivery, and takeaway; status updates sync with owner endpoints."""

    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='kds-scope-owner',
            email='kds-scope-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Scope Owner',
        )
        self.staff_user = UserModel.objects.create_user(
            username='kds-scope-staff',
            email='kds-scope-staff@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Scope Staff',
        )
        self.customer = UserModel.objects.create_user(
            username='kds-scope-customer',
            email='kds-scope-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Scope Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Scope Bistro',
            slug='scope-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='scope-main',
            name='Main Branch',
            city='Bengaluru',
            is_active=True,
            accepts_takeaway=True,
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
            permissions={'kds': True, 'takeaway': True, 'orders': True},
        )

        staff_token = RefreshToken.for_user(self.staff_user)
        self.staff_client = APIClient()
        self.staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')

        self.kds_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds/queue/'
        )
        self.kds_status_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds/orders'
        )
        self.delivery_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/delivery-orders/'
        )

    def _create_order(self, *, service_type, status_value, order_number):
        return Order.objects.create(
            order_number=order_number,
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            status=status_value,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('5.00'),
            total_amount=Decimal('105.00'),
            table_number='T5' if service_type == Order.ServiceType.DINE_IN else '',
        )

    def test_kds_queue_returns_dine_in_delivery_and_takeaway(self):
        delivery = self._create_order(
            service_type=Order.ServiceType.DELIVERY,
            status_value=Order.Status.CONFIRMED,
            order_number='RB37273867',
        )
        dine_in = self._create_order(
            service_type=Order.ServiceType.DINE_IN,
            status_value=Order.Status.PENDING,
            order_number='RB11111111',
        )
        takeaway = self._create_order(
            service_type=Order.ServiceType.TAKEAWAY,
            status_value=Order.Status.PREPARING,
            order_number='RB55555555',
        )

        response = self.staff_client.get(self.kds_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['data']]
        self.assertIn(dine_in.id, ids)
        self.assertIn(delivery.id, ids)
        self.assertIn(takeaway.id, ids)

    def test_delivery_orders_endpoint_returns_delivery_not_dine_in(self):
        delivery = self._create_order(
            service_type=Order.ServiceType.DELIVERY,
            status_value=Order.Status.CONFIRMED,
            order_number='RB60697022',
        )
        dine_in = self._create_order(
            service_type=Order.ServiceType.DINE_IN,
            status_value=Order.Status.PENDING,
            order_number='RB22222222',
        )

        response = self.staff_client.get(self.delivery_url, {'queue': 'preparing'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['data']['results']]
        self.assertIn(delivery.id, ids)
        self.assertNotIn(dine_in.id, ids)

    def test_owner_and_staff_kds_queue_match_for_same_branch(self):
        dine_in = self._create_order(
            service_type=Order.ServiceType.DINE_IN,
            status_value=Order.Status.ACCEPTED,
            order_number='RB33333333',
        )
        self._create_order(
            service_type=Order.ServiceType.DELIVERY,
            status_value=Order.Status.PREPARING,
            order_number='RB44444444',
        )

        staff_res = self.staff_client.get(self.kds_url)
        owner_res = self.owner_client.get(self.kds_url)
        self.assertEqual(staff_res.status_code, status.HTTP_200_OK)
        self.assertEqual(owner_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [row['id'] for row in staff_res.data['data']],
            [row['id'] for row in owner_res.data['data']],
        )
        self.assertIn(dine_in.id, [row['id'] for row in staff_res.data['data']])

    def test_kds_delivery_status_update_syncs_with_owner_delivery_endpoint(self):
        delivery = self._create_order(
            service_type=Order.ServiceType.DELIVERY,
            status_value=Order.Status.PREPARING,
            order_number='RB77777777',
        )

        patch_res = self.staff_client.patch(
            f'{self.kds_status_url}/{delivery.id}/status/',
            {'status': 'ready', 'version': delivery.version},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['data']['status'], Order.Status.READY)

        owner_res = self.owner_client.get(self.delivery_url, {'queue': 'ready'})
        self.assertEqual(owner_res.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in owner_res.data['data']['results']]
        self.assertIn(delivery.id, ids)

        delivery.refresh_from_db()
        self.assertEqual(delivery.status, Order.Status.READY)

    def test_kds_delivery_accept_maps_accepted_to_confirmed(self):
        delivery = self._create_order(
            service_type=Order.ServiceType.DELIVERY,
            status_value=Order.Status.PENDING,
            order_number='RB88888888',
        )

        patch_res = self.staff_client.patch(
            f'{self.kds_status_url}/{delivery.id}/status/',
            {'status': 'accepted', 'version': delivery.version, 'prep_minutes': 20},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['data']['status'], Order.Status.CONFIRMED)

        owner_res = self.owner_client.get(self.delivery_url, {'queue': 'preparing'})
        self.assertEqual(owner_res.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in owner_res.data['data']['results']]
        self.assertIn(delivery.id, ids)
