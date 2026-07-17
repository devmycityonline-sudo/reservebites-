"""Customer order support ticket APIs."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, Branch, Notification, Permission, Restaurant, Role, User
from rb.order_models import Order
from rb.platform_models import SupportTicket, TicketMessage

UserModel = get_user_model()


class CustomerSupportTicketTests(APITestCase):
    def setUp(self):
        self.customer = UserModel.objects.create_user(
            username='support_customer',
            email='support_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Support Customer',
        )
        self.other_customer = UserModel.objects.create_user(
            username='support_other',
            email='support_other@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        owner = UserModel.objects.create_user(
            username='support_owner',
            email='support_owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Support Test Kitchen',
            city='Pune',
            owner=owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            city='Pune',
            address='Pune',
            is_active=True,
        )
        self.order = Order.objects.create(
            order_number='RB-SUPPORT-01',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('200.00'),
            total_amount=Decimal('200.00'),
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='support_area_admin',
            email='support_area_admin@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
        )
        AreaAdmin.objects.create(user=self.area_admin_user, cities=['Pune'], states=[])
        support_perm, _ = Permission.objects.get_or_create(
            codename='support.manage',
            defaults={'name': 'Manage Support', 'applicable_panels': ['admin']},
        )
        area_role, _ = Role.objects.update_or_create(
            slug=User.Role.AREA_ADMIN,
            defaults={'name': User.Role.AREA_ADMIN, 'panel': 'admin'},
        )
        area_role.permissions.set([support_perm])

        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.customer).access_token}',
        )

    def test_customer_creates_order_support_ticket(self):
        response = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'refund_request',
                'description': 'I did not receive my full order and need a refund.',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['order_id'], self.order.id)
        self.assertEqual(response.data['category'], 'refund_request')
        self.assertEqual(response.data['status'], 'open')
        self.assertEqual(len(response.data['messages']), 1)
        ticket = SupportTicket.objects.get(pk=response.data['id'])
        self.assertEqual(ticket.priority, SupportTicket.Priority.HIGH)
        self.assertEqual(ticket.messages.count(), 1)

    def test_customer_cannot_create_ticket_for_other_users_order(self):
        response = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id + 9999,
                'category': 'other',
                'description': 'Trying to file on a missing order id.',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_customer_lists_and_views_own_ticket(self):
        create = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'wrong_missing_items',
                'description': 'Received paneer instead of chicken biryani.',
            },
            format='json',
        )
        ticket_id = create.data['id']
        listing = self.client.get('/api/customer/support/tickets/')
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertEqual(len(listing.data['results']), 1)

        detail = self.client.get(f'/api/customer/support/tickets/{ticket_id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['restaurant_name'], self.restaurant.name)

    def test_admin_reply_visible_to_customer(self):
        create = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'payment_issue',
                'description': 'I was charged twice for this order.',
            },
            format='json',
        )
        ticket_id = create.data['id']
        super_admin = UserModel.objects.create_user(
            username='support_super',
            email='support_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        admin_client = APIClient()
        admin_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(super_admin).access_token}',
        )
        admin_client.post(
            f'/api/admin/support/tickets/{ticket_id}/reply/',
            {'message': 'Refund initiated. It will reflect in 3-5 business days.'},
            format='json',
        )
        admin_client.patch(
            f'/api/admin/support/tickets/{ticket_id}/',
            {'status': 'resolved'},
            format='json',
        )

        detail = self.client.get(f'/api/customer/support/tickets/{ticket_id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['status'], 'resolved')
        self.assertEqual(len(detail.data['messages']), 2)
        self.assertTrue(any('Refund initiated' in msg['message'] for msg in detail.data['messages']))

    def test_area_admin_sees_only_assigned_tickets(self):
        create = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'not_received',
                'description': 'Order never arrived at my address.',
            },
            format='json',
        )
        ticket_id = create.data['id']
        ticket = SupportTicket.objects.get(pk=ticket_id)
        ticket.assigned_to = self.area_admin_user
        ticket.save(update_fields=['assigned_to', 'updated_at'])

        area_client = APIClient()
        area_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.area_admin_user).access_token}',
        )
        response = area_client.get('/api/admin/support/tickets/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['results']]
        self.assertIn(ticket_id, ids)
        row = next(item for item in response.data['results'] if item['id'] == ticket_id)
        self.assertEqual(row['order_number'], self.order.order_number)
        self.assertEqual(row['restaurant_name'], self.restaurant.name)

    def test_area_admin_cannot_reassign_ticket(self):
        create = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'other',
                'description': 'Need help with this order issue urgently.',
            },
            format='json',
        )
        ticket = SupportTicket.objects.get(pk=create.data['id'])
        ticket.assigned_to = self.area_admin_user
        ticket.save(update_fields=['assigned_to', 'updated_at'])
        super_admin = UserModel.objects.create_user(
            username='support_super_reassign_target',
            email='support_super_reassign_target@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        area_client = APIClient()
        area_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.area_admin_user).access_token}',
        )
        response = area_client.patch(
            f'/api/admin/support/tickets/{ticket.id}/',
            {'assigned_to': super_admin.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        ticket.refresh_from_db()
        self.assertEqual(ticket.assigned_to_id, self.area_admin_user.id)

    def test_assignment_creates_persisted_notification(self):
        create = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'payment_issue',
                'description': 'Double charge still unresolved.',
            },
            format='json',
        )
        ticket_id = create.data['id']
        super_admin = UserModel.objects.create_user(
            username='support_super_assign',
            email='support_super_assign@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        admin_client = APIClient()
        admin_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(super_admin).access_token}',
        )
        response = admin_client.patch(
            f'/api/admin/support/tickets/{ticket_id}/',
            {'assigned_to': self.area_admin_user.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notice = Notification.objects.filter(user=self.area_admin_user).first()
        self.assertIsNotNone(notice)
        self.assertIn('Support ticket assigned', notice.title)

    def test_area_admin_support_admins_directory_is_geo_scoped(self):
        peer_same = UserModel.objects.create_user(
            username='support_area_peer_pune',
            email='support_area_peer_pune@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
            full_name='Peer Pune',
        )
        AreaAdmin.objects.create(user=peer_same, cities=['Pune'], states=[])
        peer_other = UserModel.objects.create_user(
            username='support_area_peer_mumbai',
            email='support_area_peer_mumbai@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
            full_name='Peer Mumbai',
        )
        AreaAdmin.objects.create(user=peer_other, cities=['Mumbai'], states=[])
        super_admin = UserModel.objects.create_user(
            username='support_super_directory',
            email='support_super_directory@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )

        area_client = APIClient()
        area_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.area_admin_user).access_token}',
        )
        response = area_client.get('/api/admin/support/tickets/admins/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        emails = {row['email'] for row in response.data['results']}
        self.assertIn(self.area_admin_user.email, emails)
        self.assertIn(peer_same.email, emails)
        self.assertNotIn(peer_other.email, emails)
        self.assertNotIn(super_admin.email, emails)

        super_client = APIClient()
        super_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(super_admin).access_token}',
        )
        super_response = super_client.get('/api/admin/support/tickets/admins/')
        self.assertEqual(super_response.status_code, status.HTTP_200_OK)
        super_emails = {row['email'] for row in super_response.data['results']}
        self.assertIn(peer_other.email, super_emails)
        self.assertIn(super_admin.email, super_emails)

    def test_duplicate_open_ticket_blocked(self):
        self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'other',
                'description': 'First open ticket about this order.',
            },
            format='json',
        )
        response = self.client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'other',
                'description': 'Second ticket should be blocked while first is open.',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
