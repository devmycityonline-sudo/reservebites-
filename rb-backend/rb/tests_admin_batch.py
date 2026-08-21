"""ADM-03/04/10/13 admin batch tests."""

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Restaurant, User
from rb.order_models import DeliveryAgent, DeliveryAgentProfile
from rb.platform_models import SupportTicket
from rb.support_sla import due_at_for_priority, ticket_is_overdue

UserModel = get_user_model()


class AdminBulkUserTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='bulk_super',
            email='bulk_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='bulk_customer',
            email='bulk_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            is_active=True,
        )
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}',
        )

    def test_bulk_deactivate_users(self):
        response = self.client.post(
            '/api/admin/users/bulk-update/',
            {'user_ids': [self.customer.id], 'action': 'deactivate'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['updated'], 1)
        self.customer.refresh_from_db()
        self.assertFalse(self.customer.is_active)

    def test_bulk_role_change_is_disabled(self):
        response = self.client.post(
            '/api/admin/users/bulk-update/',
            {'user_ids': [self.customer.id], 'action': 'set_role', 'role': 'restaurant_owner'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.role, User.Role.CUSTOMER)


class AdminBulkRestaurantTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='bulk_rest_super',
            email='bulk_rest_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        owner = UserModel.objects.create_user(
            username='bulk_rest_owner',
            email='bulk_rest_owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Bulk Suspend Kitchen',
            city='Mumbai',
            owner=owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}',
        )

    def test_bulk_suspend_restaurants(self):
        response = self.client.post(
            '/api/admin/restaurants/bulk-status/',
            {'restaurant_ids': [self.restaurant.id], 'action': 'suspend'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['updated'], 1)
        self.assertEqual(response.data['skipped'], 0)
        self.restaurant.refresh_from_db()
        self.assertFalse(self.restaurant.is_active)

    def test_bulk_activate_already_active_is_noop(self):
        response = self.client.post(
            '/api/admin/restaurants/bulk-status/',
            {'restaurant_ids': [self.restaurant.id], 'action': 'activate'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['updated'], 0)
        self.assertEqual(response.data['skipped'], 1)
        self.restaurant.refresh_from_db()
        self.assertTrue(self.restaurant.is_active)

    def test_bulk_suspend_already_suspended_is_noop(self):
        self.restaurant.is_active = False
        self.restaurant.save(update_fields=['is_active'])

        response = self.client.post(
            '/api/admin/restaurants/bulk-status/',
            {'restaurant_ids': [self.restaurant.id], 'action': 'suspend'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['updated'], 0)
        self.assertEqual(response.data['skipped'], 1)
        self.restaurant.refresh_from_db()
        self.assertFalse(self.restaurant.is_active)

    def test_bulk_mixed_status_only_updates_matching_rows(self):
        owner = UserModel.objects.get(username='bulk_rest_owner')
        suspended = Restaurant.objects.create(
            name='Bulk Activate Kitchen',
            city='Mumbai',
            owner=owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=False,
        )

        response = self.client.post(
            '/api/admin/restaurants/bulk-status/',
            {'restaurant_ids': [self.restaurant.id, suspended.id], 'action': 'activate'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['updated'], 1)
        self.assertEqual(response.data['skipped'], 1)

        self.restaurant.refresh_from_db()
        suspended.refresh_from_db()
        self.assertTrue(self.restaurant.is_active)
        self.assertTrue(suspended.is_active)


class SupportTicketSlaTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='sla_super',
            email='sla_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='sla_customer',
            email='sla_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}',
        )

    def test_ticket_gets_due_at_on_create(self):
        ticket = SupportTicket.objects.create(
            user=self.customer,
            subject='Late delivery',
            priority=SupportTicket.Priority.HIGH,
        )
        self.assertIsNotNone(ticket.due_at)
        expected = due_at_for_priority(SupportTicket.Priority.HIGH, anchor=ticket.created_at)
        self.assertEqual(ticket.due_at, expected)

    def test_priority_change_recomputes_due_at(self):
        ticket = SupportTicket.objects.create(
            user=self.customer,
            subject='Billing issue',
            priority=SupportTicket.Priority.LOW,
        )
        response = self.client.patch(
            f'/api/admin/support/tickets/{ticket.id}/',
            {'priority': SupportTicket.Priority.HIGH},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ticket.refresh_from_db()
        self.assertEqual(
            ticket.due_at,
            due_at_for_priority(SupportTicket.Priority.HIGH, anchor=ticket.created_at),
        )

    def test_overdue_flag_in_list(self):
        ticket = SupportTicket.objects.create(
            user=self.customer,
            subject='Overdue ticket',
            priority=SupportTicket.Priority.HIGH,
        )
        ticket.due_at = timezone.now() - timezone.timedelta(hours=1)
        ticket.save(update_fields=['due_at'])
        self.assertTrue(ticket_is_overdue(ticket))

        response = self.client.get('/api/admin/support/tickets/', {'overdue': 'true'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['results']]
        self.assertIn(ticket.id, ids)
        row = next(item for item in response.data['results'] if item['id'] == ticket.id)
        self.assertTrue(row['is_overdue'])


class UnifiedDeliveryAgentListTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='agent_super',
            email='agent_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.portal_agent = DeliveryAgent.objects.create(
            name='Portal Agent',
            email='portal_agent@test.com',
            phone='9000000001',
            city='Pune',
            vehicle_type='bike',
            status=DeliveryAgent.Status.PENDING,
        )
        legacy_user = UserModel.objects.create_user(
            username='legacy_agent',
            email='legacy_agent@test.com',
            password='pass12345',
            role=User.Role.DELIVERY_AGENT,
            full_name='Legacy Agent',
            phone='9000000002',
        )
        self.legacy_profile = DeliveryAgentProfile.objects.create(
            user=legacy_user,
            city='Delhi',
            vehicle_type='bike',
            approval_status=DeliveryAgentProfile.ApprovalStatus.PENDING,
        )
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}',
        )

    def test_unified_list_includes_portal_and_legacy(self):
        response = self.client.get('/api/admin/delivery-agents/unified/', {'status': 'pending'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        unified_ids = {row['unified_id'] for row in response.data['results']}
        self.assertIn(f'portal-{self.portal_agent.id}', unified_ids)
        self.assertIn(f'legacy-{self.legacy_profile.id}', unified_ids)

    def test_unified_approve_legacy(self):
        response = self.client.post(
            f'/api/admin/delivery-agents/unified/legacy-{self.legacy_profile.id}/approve/',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.legacy_profile.refresh_from_db()
        self.assertEqual(
            self.legacy_profile.approval_status,
            DeliveryAgentProfile.ApprovalStatus.APPROVED,
        )
