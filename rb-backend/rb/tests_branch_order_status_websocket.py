import asyncio
import uuid
from decimal import Decimal

from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import generate_qr_secret, issue_kiosk_token
from rb.models import Branch, Kiosk, Restaurant, User
from rb.order_models import DriveThroughSettings, Order
from rb.pos_services import build_pos_line_items, create_pos_order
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
class BranchOrderStatusWebsocketTests(TransactionTestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='branch-ws-owner',
            email='branch-ws-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Branch WS Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='branch-ws-customer',
            email='branch-ws-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Branch WS Customer',
            phone='9999000001',
        )
        self.restaurant = Restaurant.objects.create(
            name='Branch WS Place',
            slug='branch-ws-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='branch-ws-main',
            name='Main',
            is_active=True,
            accepts_takeaway=True,
        )
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Branch WS Burger',
            base_price=Decimal('120.00'),
            is_available=True,
            is_active=True,
        )
        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Counter 1',
            pin='123456',
            qr_secret=generate_qr_secret(),
        )

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_token = str(owner_token.access_token)
        customer_token = RefreshToken.for_user(self.customer)
        self.customer_token = str(customer_token.access_token)

        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.owner_token}')
        self.customer_client = APIClient()
        self.customer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.customer_token}')

    def _branch_ws_path(self):
        return f'/ws/branches/{self.branch.id}/orders/?token={self.owner_token}'

    def _branch_communicator(self):
        communicator = WebsocketCommunicator(application, self._branch_ws_path())
        communicator.scope['headers'] = [(b'origin', b'http://localhost')]
        return communicator

    def _create_menu_order(self, *, service_type: str, order_source: str = 'app') -> Order:
        return Order.objects.create(
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            subtotal=Decimal('120.00'),
            tax_amount=Decimal('6.00'),
            total_amount=Decimal('126.00'),
            payment_method='cash',
            payment_status=Order.PaymentStatus.PENDING,
            status=Order.Status.PENDING,
            order_source=order_source,
            idempotency_key=str(uuid.uuid4()),
            version=0,
        )

    def _receive_branch_update(self, communicator, *, expected_order_id: int, expected_status: str):
        async def run():
            connected, _ = await communicator.connect()
            self.assertTrue(connected)
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['type'], 'order.status_update')
            self.assertEqual(message['order_id'], expected_order_id)
            self.assertEqual(message['branch_id'], self.branch.id)
            self.assertEqual(message['status'], expected_status)
            await communicator.disconnect()

        asyncio.run(run())

    def test_owner_can_subscribe_to_branch_orders(self):
        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_customer_cannot_subscribe_to_branch_orders(self):
        async def run():
            path = f'/ws/branches/{self.branch.id}/orders/?token={self.customer_token}'
            communicator = WebsocketCommunicator(application, path)
            communicator.scope['headers'] = [(b'origin', b'http://localhost')]
            connected, _ = await communicator.connect()
            self.assertFalse(connected)
            await communicator.disconnect()

        asyncio.run(run())

    def test_log_order_status_change_broadcasts_to_branch_group(self):
        order = self._create_menu_order(service_type=Order.ServiceType.TAKEAWAY)

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def emit_status_change():
                old_status = order.status
                order.status = Order.Status.CONFIRMED
                order.save(update_fields=['status', 'updated_at'])
                log_order_status_change(order, old_status, order.status, changed_by=self.owner)

            await sync_to_async(emit_status_change)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['service_type'], Order.ServiceType.TAKEAWAY)
            self.assertEqual(message['status'], Order.Status.CONFIRMED)
            await communicator.disconnect()

        asyncio.run(run())

    def test_takeaway_status_change_broadcasts_to_branch(self):
        response = self.customer_client.post(
            '/api/orders/takeaway/',
            {
                'branch_id': self.branch.id,
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
                'idempotency_key': str(uuid.uuid4()),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order_id = response.data['data']['id']

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def update_status():
                self.owner_client.patch(
                    f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway-orders/{order_id}/status/',
                    {'status': 'confirmed', 'version': 0, 'prep_minutes': 15},
                    format='json',
                )

            await sync_to_async(update_status)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['order_id'], order_id)
            self.assertEqual(message['service_type'], Order.ServiceType.TAKEAWAY)
            self.assertEqual(message['status'], Order.Status.CONFIRMED)
            await communicator.disconnect()

        asyncio.run(run())

    def test_delivery_status_change_broadcasts_to_branch(self):
        order = self._create_menu_order(service_type=Order.ServiceType.DELIVERY)

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def update_status():
                self.owner_client.patch(
                    f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/delivery-orders/{order.id}/status/',
                    {'status': 'confirmed', 'version': 0, 'prep_minutes': 20},
                    format='json',
                )

            await sync_to_async(update_status)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['order_id'], order.id)
            self.assertEqual(message['service_type'], Order.ServiceType.DELIVERY)
            self.assertEqual(message['status'], Order.Status.CONFIRMED)
            await communicator.disconnect()

        asyncio.run(run())

    def test_dine_in_kiosk_status_change_broadcasts_to_branch(self):
        device = APIClient()
        device.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(self.kiosk)}')

        create = device.post(
            '/api/kiosk/orders/',
            {
                'service_type': 'dine_in',
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
                'idempotency_key': str(uuid.uuid4()),
                'table_number': 'T1',
            },
            format='json',
        )
        self.assertEqual(create.status_code, status.HTTP_201_CREATED)
        order_id = create.data['data']['id']

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def update_status():
                self.owner_client.patch(
                    f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds/orders/{order_id}/status/',
                    {'status': 'confirmed', 'version': 0, 'prep_minutes': 12},
                    format='json',
                )

            await sync_to_async(update_status)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['order_id'], order_id)
            self.assertEqual(message['service_type'], Order.ServiceType.DINE_IN)
            self.assertEqual(message['status'], Order.Status.ACCEPTED)
            await communicator.disconnect()

        asyncio.run(run())

    def test_drive_through_status_change_broadcasts_to_branch(self):
        line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DRIVE_THROUGH,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            vehicle_number='KA01AB1234',
        )
        order_id = order.id

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def update_status():
                self.owner_client.post(
                    f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/drive-through/queue/{order_id}/action/',
                    {'action': 'accept', 'prep_minutes': 10},
                    format='json',
                )

            await sync_to_async(update_status)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['order_id'], order_id)
            self.assertEqual(message['service_type'], Order.ServiceType.DRIVE_THROUGH)
            self.assertEqual(message['status'], Order.Status.CONFIRMED)
            await communicator.disconnect()

        asyncio.run(run())

    def test_kds_status_change_for_takeaway_broadcasts_to_branch(self):
        """KDS endpoint also serves takeaway/delivery/dine-in kitchen updates."""
        order = self._create_menu_order(service_type=Order.ServiceType.TAKEAWAY, order_source='kiosk')
        order.status = Order.Status.CONFIRMED
        order.save(update_fields=['status', 'updated_at'])

        async def run():
            communicator = self._branch_communicator()
            connected, _ = await communicator.connect()
            self.assertTrue(connected)

            def update_status():
                self.owner_client.patch(
                    f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/kds/orders/{order.id}/status/',
                    {'status': 'preparing', 'version': 0},
                    format='json',
                )

            await sync_to_async(update_status)()
            message = await communicator.receive_json_from(timeout=3)
            self.assertEqual(message['order_id'], order.id)
            self.assertEqual(message['status'], Order.Status.PREPARING)
            await communicator.disconnect()

        asyncio.run(run())
