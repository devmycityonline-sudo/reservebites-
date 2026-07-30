import asyncio
import json

from asgiref.sync import sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant, User
from rb.order_models import Order
from rb.takeaway_services import log_order_status_change
from rb.test_utils.tax_fixtures import create_menu_item_with_tax
from rb_backend.asgi import application

UserModel = get_user_model()


@override_settings(
    CHANNEL_LAYERS={
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer',
        },
    },
)
class OrderStatusWebsocketTests(TransactionTestCase):
    def setUp(self):
        self.customer = UserModel.objects.create_user(
            username='ws-customer',
            email='ws-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='WS Customer',
            phone='8888888888',
        )
        self.other_customer = UserModel.objects.create_user(
            username='ws-other',
            email='ws-other@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Other Customer',
            phone='7777777777',
        )
        owner = UserModel.objects.create_user(
            username='ws-owner',
            email='ws-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='WS Owner',
        )
        restaurant = Restaurant.objects.create(
            name='WS Place',
            slug='ws-place',
            owner=owner,
            is_active=True,
        )
        branch = Branch.objects.create(
            restaurant=restaurant,
            branch_code='ws-branch',
            name='Main',
            is_active=True,
            accepts_takeaway=True,
        )
        category = MenuCategory.objects.create(branch=branch, name='Mains')
        menu_item = create_menu_item_with_tax(
            category=category,
            branch=branch,
            name='Burger',
            base_price='100.00',
            is_available=True,
            is_active=True,
        )

        token = RefreshToken.for_user(self.customer)
        self.customer_token = str(token.access_token)
        other_token = RefreshToken.for_user(self.other_customer)
        self.other_token = str(other_token.access_token)

        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.customer_token}')
        response = self.client.post(
            '/api/orders/takeaway/',
            {
                'branch_id': branch.id,
                'items': [{'menu_item_id': menu_item.id, 'quantity': 1, 'addon_ids': []}],
                'idempotency_key': 'ws-order-key-1',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.order = Order.objects.get(pk=response.data['data']['id'])

    def _ws_path(self, order_id, token):
        return f'/ws/orders/{order_id}/?token={token}'

    def _communicator(self, order_id, token):
        path = self._ws_path(order_id, token)
        communicator = WebsocketCommunicator(application, path)
        communicator.scope['headers'] = [(b'origin', b'http://localhost')]
        return communicator

    def test_rejects_unauthenticated_connection(self):
        async def run():
            communicator = self._communicator(self.order.id, '')
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_rejects_wrong_customer(self):
        async def run():
            communicator = self._communicator(self.order.id, self.other_token)
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_customer_can_subscribe(self):
        async def run():
            communicator = self._communicator(self.order.id, self.customer_token)
            connected, _ = await communicator.connect()
            self.assertTrue(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_broadcast_on_status_change(self):
        async def run():
            communicator = self._communicator(self.order.id, self.customer_token)
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def emit_status_change():
                old_status = self.order.status
                self.order.status = Order.Status.CONFIRMED
                self.order.save(update_fields=['status', 'updated_at'])
                log_order_status_change(
                    self.order,
                    old_status,
                    self.order.status,
                    changed_by=None,
                )

            await sync_to_async(emit_status_change)()

            message = await communicator.receive_json_from(timeout=2)
            self.assertEqual(message['type'], 'order.status_update')
            self.assertEqual(message['order_id'], self.order.id)
            self.assertEqual(message['status'], Order.Status.CONFIRMED)
            self.assertEqual(message['old_status'], Order.Status.PENDING)
            self.assertIn('updated_at', message)

            await communicator.disconnect()

        asyncio.run(run())

    def test_group_send_reaches_subscriber(self):
        async def run():
            communicator = self._communicator(self.order.id, self.customer_token)
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            channel_layer = get_channel_layer()
            payload = {
                'type': 'order.status_update',
                'order_id': self.order.id,
                'order_number': self.order.order_number,
                'status': 'preparing',
                'old_status': 'confirmed',
                'updated_at': None,
            }
            await channel_layer.group_send(
                f'order_{self.order.id}',
                {'type': 'order.status_update', 'payload': payload},
            )

            message = await communicator.receive_json_from(timeout=2)
            self.assertEqual(message['status'], 'preparing')

            await communicator.disconnect()

        asyncio.run(run())
