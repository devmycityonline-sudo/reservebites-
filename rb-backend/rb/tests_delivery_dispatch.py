"""DEL-06: auto-dispatch delivery orders to online agents."""

import threading
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.delivery_dispatch_services import (
    agent_is_eligible_for_dispatch,
    try_auto_dispatch_delivery_order,
)
from rb.models import Branch, CustomerAddress, Restaurant, RestaurantStaff, User
from rb.order_models import DeliveryAgentProfile, Order

UserModel = get_user_model()


class DeliveryDispatchTestMixin:
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='dispatch-owner',
            email='dispatch-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Dispatch Owner',
        )
        self.staff_user = UserModel.objects.create_user(
            username='dispatch-staff',
            email='dispatch-staff@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Dispatch Staff',
        )
        self.customer = UserModel.objects.create_user(
            username='dispatch-customer',
            email='dispatch-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Dispatch Customer',
        )
        self.agent_user = UserModel.objects.create_user(
            username='dispatch-agent',
            email='dispatch-agent@example.com',
            password='pass12345',
            role=User.Role.DELIVERY_AGENT,
            full_name='Dispatch Agent',
            is_active=True,
        )
        self.offline_agent_user = UserModel.objects.create_user(
            username='dispatch-agent-offline',
            email='dispatch-agent-offline@example.com',
            password='pass12345',
            role=User.Role.DELIVERY_AGENT,
            full_name='Offline Agent',
            is_active=True,
        )
        self.restaurant = Restaurant.objects.create(
            name='Dispatch Bistro',
            slug='dispatch-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='dispatch-main',
            name='Main Branch',
            city='Bengaluru',
            is_active=True,
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
            permissions={'orders': True, 'takeaway': True, 'kds': True},
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            house_no='12',
            area='Koramangala',
            city='Bengaluru',
            state='Karnataka',
            pincode='560034',
        )
        self.agent_profile = DeliveryAgentProfile.objects.create(
            user=self.agent_user,
            city='Bengaluru',
            areas=['Koramangala'],
            approval_status=DeliveryAgentProfile.ApprovalStatus.APPROVED,
            is_online=True,
        )
        self.offline_profile = DeliveryAgentProfile.objects.create(
            user=self.offline_agent_user,
            city='Bengaluru',
            areas=['Koramangala'],
            approval_status=DeliveryAgentProfile.ApprovalStatus.APPROVED,
            is_online=False,
        )

        staff_token = RefreshToken.for_user(self.staff_user)
        self.staff_client = APIClient()
        self.staff_client.credentials(HTTP_AUTHORIZATION=f'Bearer {staff_token.access_token}')

        agent_token = RefreshToken.for_user(self.agent_user)
        self.agent_client = APIClient()
        self.agent_client.credentials(HTTP_AUTHORIZATION=f'Bearer {agent_token.access_token}')

        self.status_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}'
            f'/delivery-orders/{{order_id}}/status/'
        )

    def _create_delivery_order(self, *, order_number: str, status_value=Order.Status.PREPARING):
        return Order.objects.create(
            order_number=order_number,
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=status_value,
            subtotal=Decimal('200.00'),
            tax_amount=Decimal('10.00'),
            delivery_fee=Decimal('30.00'),
            total_amount=Decimal('240.00'),
            delivery_address=self.address,
        )

    def _mark_ready_via_api(self, order: Order):
        return self.staff_client.patch(
            self.status_url.format(order_id=order.id),
            {'status': 'ready', 'version': order.version},
            format='json',
        )


class DeliveryDispatchServiceTests(DeliveryDispatchTestMixin, APITestCase):
    def test_auto_assigns_to_online_agent_in_zone(self):
        order = self._create_delivery_order(
            order_number='RB-DEL-001',
            status_value=Order.Status.READY,
        )
        result = try_auto_dispatch_delivery_order(order)
        order.refresh_from_db()

        self.assertTrue(result.assigned)
        self.assertEqual(result.agent_user_id, self.agent_user.id)
        self.assertEqual(order.delivery_agent_id, self.agent_user.id)
        self.assertEqual(order.status, Order.Status.PICKED_UP)
        self.assertIsNotNone(order.assigned_at)
        self.assertTrue(agent_is_eligible_for_dispatch(self.agent_profile))

    def test_offline_agent_not_assigned(self):
        self.agent_profile.is_online = False
        self.agent_profile.save(update_fields=['is_online'])

        order = self._create_delivery_order(
            order_number='RB-DEL-002',
            status_value=Order.Status.READY,
        )
        result = try_auto_dispatch_delivery_order(order)
        order.refresh_from_db()

        self.assertFalse(result.assigned)
        self.assertIsNone(order.delivery_agent_id)
        self.assertEqual(order.status, Order.Status.READY)

    def test_no_eligible_agent_leaves_order_in_manual_pool(self):
        self.agent_profile.areas = ['Indiranagar']
        self.agent_profile.save(update_fields=['areas'])

        order = self._create_delivery_order(
            order_number='RB-DEL-003',
            status_value=Order.Status.READY,
        )
        result = try_auto_dispatch_delivery_order(order)
        order.refresh_from_db()

        self.assertFalse(result.assigned)
        self.assertEqual(result.reason, 'no_eligible_agent')
        self.assertIsNone(order.delivery_agent_id)
        self.assertEqual(order.status, Order.Status.READY)

        available = self.agent_client.get('/api/delivery/orders/available/')
        self.assertEqual(available.status_code, status.HTTP_200_OK)
        ids = {row['order_number'] for row in available.data}
        self.assertNotIn(order.order_number, ids)

    def test_lowest_active_delivery_count_wins(self):
        busy_agent_user = UserModel.objects.create_user(
            username='dispatch-agent-busy',
            email='dispatch-agent-busy@example.com',
            password='pass12345',
            role=User.Role.DELIVERY_AGENT,
            is_active=True,
        )
        DeliveryAgentProfile.objects.create(
            user=busy_agent_user,
            city='Bengaluru',
            areas=['Koramangala'],
            approval_status=DeliveryAgentProfile.ApprovalStatus.APPROVED,
            is_online=True,
        )
        Order.objects.create(
            order_number='RB-DEL-BUSY',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.OUT_FOR_DELIVERY,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('5.00'),
            total_amount=Decimal('105.00'),
            delivery_address=self.address,
            delivery_agent=busy_agent_user,
        )

        order = self._create_delivery_order(
            order_number='RB-DEL-004',
            status_value=Order.Status.READY,
        )
        result = try_auto_dispatch_delivery_order(order)
        order.refresh_from_db()

        self.assertTrue(result.assigned)
        self.assertEqual(order.delivery_agent_id, self.agent_user.id)

    def test_ready_hook_auto_assigns_via_api(self):
        order = self._create_delivery_order(order_number='RB-DEL-005')
        response = self._mark_ready_via_api(order)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        order.refresh_from_db()
        self.assertEqual(order.delivery_agent_id, self.agent_user.id)
        self.assertEqual(order.status, Order.Status.PICKED_UP)

        my_orders = self.agent_client.get('/api/delivery/orders/my/')
        self.assertEqual(my_orders.status_code, status.HTTP_200_OK)
        numbers = {row['order_number'] for row in my_orders.data}
        self.assertIn(order.order_number, numbers)

        available = self.agent_client.get('/api/delivery/orders/available/')
        numbers = {row['order_number'] for row in available.data}
        self.assertNotIn(order.order_number, numbers)


class DeliveryDispatchConcurrencyTests(DeliveryDispatchTestMixin, TransactionTestCase):
    def test_concurrent_dispatch_on_same_order_assigns_once(self):
        order = self._create_delivery_order(order_number='RB-DEL-RACE', status_value=Order.Status.READY)
        results: list = []
        barrier = threading.Barrier(2)

        def _dispatch():
            barrier.wait()
            try:
                results.append(try_auto_dispatch_delivery_order(order.id))
            finally:
                connection.close()

        threads = [threading.Thread(target=_dispatch) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        order.refresh_from_db()
        assigned_count = sum(1 for result in results if result.assigned)
        self.assertEqual(assigned_count, 1)
        self.assertEqual(order.delivery_agent_id, self.agent_user.id)
        self.assertEqual(order.status, Order.Status.PICKED_UP)
