"""WebSocket live chat for support tickets."""

import asyncio
import json

from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import AreaAdmin, Branch, Permission, Restaurant, Role, User
from rb.order_models import Order
from rb.platform_models import SupportTicket
from rb_backend.asgi import application

UserModel = get_user_model()


@override_settings(
    CHANNEL_LAYERS={
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer',
        },
    },
)
class SupportTicketWebsocketTests(TransactionTestCase):
    def setUp(self):
        self.customer = UserModel.objects.create_user(
            username='ticket-ws-customer',
            email='ticket-ws-customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Ticket Customer',
        )
        self.other_customer = UserModel.objects.create_user(
            username='ticket-ws-other',
            email='ticket-ws-other@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        owner = UserModel.objects.create_user(
            username='ticket-ws-owner',
            email='ticket-ws-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Ticket WS Kitchen',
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
            order_number='RB-TICKET-WS-01',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal='200.00',
            total_amount='200.00',
        )

        self.super_admin = UserModel.objects.create_user(
            username='ticket-ws-super',
            email='ticket-ws-super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.area_admin_user = UserModel.objects.create_user(
            username='ticket-ws-area',
            email='ticket-ws-area@test.com',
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

        self.customer_token = str(RefreshToken.for_user(self.customer).access_token)
        self.other_token = str(RefreshToken.for_user(self.other_customer).access_token)
        self.admin_token = str(RefreshToken.for_user(self.super_admin).access_token)
        self.area_token = str(RefreshToken.for_user(self.area_admin_user).access_token)

        self.out_area_admin = UserModel.objects.create_user(
            username='ticket-ws-area-out',
            email='ticket-ws-area-out@test.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
        )
        AreaAdmin.objects.create(user=self.out_area_admin, cities=['Mumbai'], states=[])
        self.out_area_token = str(RefreshToken.for_user(self.out_area_admin).access_token)

        self.customer_client = APIClient()
        self.customer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.customer_token}')
        create = self.customer_client.post(
            '/api/customer/support/tickets/',
            {
                'order_id': self.order.id,
                'category': 'payment_issue',
                'description': 'I was charged twice for this order.',
            },
            format='json',
        )
        self.assertEqual(create.status_code, status.HTTP_201_CREATED)
        self.ticket_id = create.data['id']

        self.admin_client = APIClient()
        self.admin_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.admin_token}')

    def _ws_path(self, ticket_id, token):
        return f'/ws/support-tickets/{ticket_id}/?token={token}'

    def _communicator(self, ticket_id, token):
        communicator = WebsocketCommunicator(application, self._ws_path(ticket_id, token))
        communicator.scope['headers'] = [(b'origin', b'http://localhost')]
        return communicator

    def test_rejects_unauthenticated_connection(self):
        async def run():
            communicator = self._communicator(self.ticket_id, '')
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_rejects_customer_not_owner(self):
        async def run():
            communicator = self._communicator(self.ticket_id, self.other_token)
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_rejects_area_admin_outside_scope(self):
        async def run():
            communicator = self._communicator(self.ticket_id, self.out_area_token)
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_customer_and_admin_can_subscribe(self):
        async def run():
            customer_comm = self._communicator(self.ticket_id, self.customer_token)
            admin_comm = self._communicator(self.ticket_id, self.admin_token)
            self.assertTrue((await customer_comm.connect())[0])
            self.assertTrue((await admin_comm.connect())[0])
            await customer_comm.disconnect()
            await admin_comm.disconnect()

        asyncio.run(run())

    def test_admin_reply_broadcasts_to_customer(self):
        async def run():
            customer_comm = self._communicator(self.ticket_id, self.customer_token)
            self.assertTrue((await customer_comm.connect())[0])

            def send_admin_reply():
                response = self.admin_client.post(
                    f'/api/admin/support/tickets/{self.ticket_id}/reply/',
                    {'message': 'We are reviewing your payment.'},
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)

            await sync_to_async(send_admin_reply)()

            payload = await customer_comm.receive_json_from(timeout=2)
            if payload['type'] == 'ticket.status_update':
                payload = await customer_comm.receive_json_from(timeout=2)
            self.assertEqual(payload['type'], 'ticket.message')
            self.assertEqual(payload['ticket_id'], self.ticket_id)
            self.assertIn('reviewing your payment', payload['message']['message'])
            self.assertTrue(payload['message']['is_staff'])

            await customer_comm.disconnect()

        asyncio.run(run())

    def test_customer_reply_broadcasts_to_admin(self):
        async def run():
            admin_comm = self._communicator(self.ticket_id, self.admin_token)
            self.assertTrue((await admin_comm.connect())[0])

            def send_customer_reply():
                response = self.customer_client.post(
                    f'/api/customer/support/tickets/{self.ticket_id}/reply/',
                    {'message': 'Here is my bank statement reference.'},
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)

            await sync_to_async(send_customer_reply)()

            payload = await admin_comm.receive_json_from(timeout=2)
            self.assertEqual(payload['type'], 'ticket.message')
            self.assertIn('bank statement', payload['message']['message'])
            self.assertEqual(payload['message']['sender_role'], User.Role.CUSTOMER)

            await admin_comm.disconnect()

        asyncio.run(run())

    def test_status_change_broadcasts_to_customer(self):
        async def run():
            customer_comm = self._communicator(self.ticket_id, self.customer_token)
            self.assertTrue((await customer_comm.connect())[0])

            def resolve_ticket():
                response = self.admin_client.patch(
                    f'/api/admin/support/tickets/{self.ticket_id}/',
                    {'status': 'resolved'},
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)

            await sync_to_async(resolve_ticket)()

            payload = await customer_comm.receive_json_from(timeout=2)
            self.assertEqual(payload['type'], 'ticket.status_update')
            self.assertEqual(payload['status'], 'resolved')

            await customer_comm.disconnect()

        asyncio.run(run())

    def test_customer_message_reopens_resolved_ticket(self):
        ticket = SupportTicket.objects.get(pk=self.ticket_id)
        ticket.status = SupportTicket.Status.RESOLVED
        ticket.save(update_fields=['status', 'updated_at'])

        async def run():
            admin_comm = self._communicator(self.ticket_id, self.admin_token)
            self.assertTrue((await admin_comm.connect())[0])

            def send_customer_reply():
                response = self.customer_client.post(
                    f'/api/customer/support/tickets/{self.ticket_id}/reply/',
                    {'message': 'The refund has not arrived yet.'},
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)

            await sync_to_async(send_customer_reply)()

            first_payload = await admin_comm.receive_json_from(timeout=2)
            if first_payload['type'] == 'ticket.status_update':
                self.assertEqual(first_payload['status'], 'in_progress')
                message_payload = await admin_comm.receive_json_from(timeout=2)
            else:
                message_payload = first_payload
            self.assertEqual(message_payload['type'], 'ticket.message')
            self.assertIn('refund has not arrived', message_payload['message']['message'])

            await sync_to_async(ticket.refresh_from_db)()
            self.assertEqual(ticket.status, SupportTicket.Status.IN_PROGRESS)

            await admin_comm.disconnect()

        asyncio.run(run())

    def test_customer_cannot_message_closed_ticket(self):
        ticket = SupportTicket.objects.get(pk=self.ticket_id)
        ticket.status = SupportTicket.Status.CLOSED
        ticket.save(update_fields=['status', 'updated_at'])

        response = self.customer_client.post(
            f'/api/customer/support/tickets/{self.ticket_id}/reply/',
            {'message': 'Please reopen this ticket.'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
