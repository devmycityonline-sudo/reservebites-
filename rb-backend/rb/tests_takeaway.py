import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant, RestaurantStaff, User
from rb.order_models import Order, OrderNumberSequence
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class TakeawayOrderTestMixin:
    def _create_menu_item(self, branch, name='Test Burger', price='100.00', is_available=True):
        """Create a menu item with an active tax category (required by GST checkout)."""
        category = MenuCategory.objects.create(branch=branch, name='Mains')
        return create_menu_item_with_tax(
            category=category,
            branch=branch,
            name=name,
            base_price=Decimal(price),
            is_available=is_available,
            is_active=True,
        )

    def _order_payload(self, branch, menu_item, **overrides):
        payload = {
            'branch_id': branch.id,
            'items': [
                {
                    'menu_item_id': menu_item.id,
                    'quantity': 1,
                    'addon_ids': [],
                }
            ],
            'special_instructions': 'No onions',
            'idempotency_key': str(uuid.uuid4()),
        }
        payload.update(overrides)
        return payload


class TakeawayOrderTests(TakeawayOrderTestMixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner-tkw',
            email='owner-tkw@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Branch Owner',
        )
        self.other_owner = UserModel.objects.create_user(
            username='owner-other',
            email='owner-other@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='customer-tkw',
            email='customer-tkw@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Takeaway Customer',
            phone='9999999999',
        )
        self.staff_user = UserModel.objects.create_user(
            username='staff-tkw',
            email='staff-tkw@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Takeaway Staff',
        )

        self.restaurant = Restaurant.objects.create(
            name='Takeaway Place',
            slug='takeaway-place',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='tkw-branch',
            name='Main',
            is_active=True,
            accepts_takeaway=True,
        )
        self.other_branch = Branch.objects.create(
            restaurant=Restaurant.objects.create(
                name='Other Place',
                slug='other-place',
                owner=self.other_owner,
                is_active=True,
            ),
            branch_code='other-branch',
            name='Other',
            is_active=True,
            accepts_takeaway=True,
        )

        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
        )

        self.menu_item = self._create_menu_item(self.branch)
        self.client = APIClient()
        customer_token = RefreshToken.for_user(self.customer)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {customer_token.access_token}')

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')

        other_owner_token = RefreshToken.for_user(self.other_owner)
        self.other_owner_client = APIClient()
        self.other_owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_owner_token.access_token}')

        self.create_url = '/api/orders/takeaway/'
        self.queue_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway-orders/'
        )

    def _place_order(self, **overrides):
        payload = self._order_payload(self.branch, self.menu_item, **overrides)
        return self.client.post(self.create_url, payload, format='json')

    def test_unavailable_menu_item_rejected(self):
        self.menu_item.is_available = False
        self.menu_item.save(update_fields=['is_available'])
        response = self._place_order()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('unavailable_items', response.data.get('errors', {}))

    def test_stale_client_price_ignored(self):
        response = self._place_order(client_total='1.00')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['data']['order_number'])
        self.assertGreater(order.total_amount, Decimal('1.00'))

    def test_duplicate_idempotency_key_returns_same_order(self):
        key = str(uuid.uuid4())
        first = self._place_order(idempotency_key=key)
        second = self._place_order(idempotency_key=key)
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data['data']['order_number'], second.data['data']['order_number'])
        self.assertEqual(Order.objects.filter(idempotency_key=key).count(), 1)

    def test_quantity_zero_rejected(self):
        payload = self._order_payload(self.branch, self.menu_item)
        payload['items'][0]['quantity'] = 0
        response = self.client.post(self.create_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_from_other_branch_cannot_view_queue(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        other_url = (
            f'/api/restaurants/my/{self.other_branch.restaurant_id}'
            f'/branches/{self.other_branch.id}/takeaway-orders/{order_id}/'
        )
        response = self.other_owner_client.get(other_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_from_other_branch_cannot_update_status(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        other_url = (
            f'/api/restaurants/my/{self.other_branch.restaurant_id}'
            f'/branches/{self.other_branch.id}/takeaway-orders/{order_id}/status/'
        )
        response = self.other_owner_client.patch(
            other_url,
            {'status': 'confirmed', 'version': 0},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_stale_version_returns_409(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        status_url = f'{self.queue_url}{order_id}/status/'
        ok = self.owner_client.patch(
            status_url,
            {'status': 'confirmed', 'version': 0, 'prep_minutes': 15},
            format='json',
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        conflict = self.owner_client.patch(
            status_url,
            {'status': 'preparing', 'version': 0},
            format='json',
        )
        self.assertEqual(conflict.status_code, status.HTTP_409_CONFLICT)
        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.status, Order.Status.CONFIRMED)

    def test_skip_status_rejected(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        status_url = f'{self.queue_url}{order_id}/status/'
        response = self.owner_client.patch(
            status_url,
            {'status': 'completed', 'version': 0},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cancel_without_reason_rejected(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        cancel_url = f'{self.queue_url}{order_id}/cancel/'
        response = self.owner_client.post(cancel_url, {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_valid_status_flow(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        status_url = f'{self.queue_url}{order_id}/status/'
        flow = ['confirmed', 'preparing', 'ready_for_pickup', 'completed']
        version = 0
        for next_status in flow:
            payload = {'status': next_status, 'version': version}
            if next_status in ('confirmed', 'accepted'):
                payload['prep_minutes'] = 15
            response = self.owner_client.patch(
                status_url,
                payload,
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            version = response.data['data']['version']


class PublicTakeawayListingTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='listing-owner',
            email='listing-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Listing Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='bitess',
            slug='bitess-listing',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            service_types=['dine_in', 'drive_through'],
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='bitess-listing-branch',
            name='Main Branch',
            is_active=True,
            accepts_takeaway=True,
        )
        self.client = APIClient()

    def test_takeaway_listing_requires_restaurant_service_type_and_branch_toggle(self):
        response = self.client.get('/api/public/restaurants/', {'service_type': 'takeaway'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row['name'] for row in response.data['results']]
        self.assertNotIn('bitess', names)

        self.restaurant.service_types = ['dine_in', 'drive_through', 'takeaway']
        self.restaurant.save(update_fields=['service_types'])
        response = self.client.get('/api/public/restaurants/', {'service_type': 'takeaway'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row['name'] for row in response.data['results']]
        self.assertIn('bitess', names)


class TakeawayOrderNumberConcurrencyTests(TakeawayOrderTestMixin, TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner-conc',
            email='owner-conc@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='customer-conc',
            email='customer-conc@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Conc Restaurant',
            slug='conc-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='conc-branch',
            name='Conc Branch',
            is_active=True,
            accepts_takeaway=True,
        )
        self.menu_item = self._create_menu_item(self.branch)
        token = RefreshToken.for_user(self.customer)
        self.auth_header = f'Bearer {token.access_token}'

    def _place_one(self):
        from django.db import close_old_connections

        close_old_connections()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=self.auth_header)
        payload = self._order_payload(self.branch, self.menu_item)
        return client.post('/api/orders/takeaway/', payload, format='json')

    def test_concurrent_order_numbers_never_collide(self):
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(self._place_one) for _ in range(8)]
            responses = [f.result() for f in as_completed(futures)]

        numbers = [r.data['data']['order_number'] for r in responses if r.status_code == 201]
        self.assertEqual(len(numbers), 8)
        self.assertEqual(len(set(numbers)), 8)
        self.assertEqual(Order.objects.filter(branch=self.branch).count(), 8)
        self.assertEqual(
            OrderNumberSequence.objects.filter(branch=self.branch).count(),
            1,
        )

    def test_concurrent_cold_start_order_numbers(self):
        """First-ever orders at a branch with no OrderNumberSequence row yet."""
        self.assertEqual(OrderNumberSequence.objects.filter(branch=self.branch).count(), 0)

        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(self._place_one) for _ in range(8)]
            responses = [f.result() for f in as_completed(futures)]

        for response in responses:
            self.assertEqual(
                response.status_code,
                status.HTTP_201_CREATED,
                getattr(response, 'data', response.content),
            )

        numbers = [r.data['data']['order_number'] for r in responses]
        self.assertEqual(len(set(numbers)), 8)
        self.assertEqual(OrderNumberSequence.objects.filter(branch=self.branch).count(), 1)


class SharedTkwSequenceCrossChannelTests(TransactionTestCase):
    """TKW numbers are shared across channels but allocated under row lock."""

    reset_sequences = True

    CHANNEL_TYPES = (
        Order.ServiceType.TAKEAWAY,
        Order.ServiceType.DINE_IN,
        Order.ServiceType.DRIVE_THROUGH,
        Order.ServiceType.DELIVERY,  # POS can place delivery; kiosk uses takeaway
    )

    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='tkw-shared-owner',
            email='tkw-shared-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='tkw-shared-cust',
            email='tkw-shared-cust@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Shared TKW Restaurant',
            slug='shared-tkw-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='shared-tkw-branch',
            name='Shared TKW Branch',
            is_active=True,
            accepts_takeaway=True,
        )

    def _allocate_and_persist(self, service_type: str, index: int) -> str:
        from django.db import close_old_connections

        from rb.takeaway_services import generate_takeaway_order_number

        close_old_connections()
        order_number = generate_takeaway_order_number(self.branch)
        Order.objects.create(
            order_number=order_number,
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            status=Order.Status.PENDING,
            subtotal=Decimal('10.00'),
            tax_amount=Decimal('0.00'),
            discount_amount=Decimal('0.00'),
            total_amount=Decimal('10.00'),
            idempotency_key=f'tkw-shared-{service_type}-{index}-{uuid.uuid4().hex}',
            payment_method='cash',
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.POS,
        )
        return order_number

    def test_sequential_allocations_are_monotonic_tkw(self):
        from django.utils import timezone

        from rb.takeaway_services import generate_takeaway_order_number

        year = timezone.now().year
        n1 = generate_takeaway_order_number(self.branch)
        Order.objects.create(
            order_number=n1,
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PENDING,
            subtotal=Decimal('10.00'),
            tax_amount=Decimal('0.00'),
            discount_amount=Decimal('0.00'),
            total_amount=Decimal('10.00'),
            idempotency_key=f'tkw-seq-1-{uuid.uuid4().hex}',
            payment_method='cash',
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.APP,
        )
        n2 = generate_takeaway_order_number(self.branch)
        self.assertEqual(n1, f'TKW-{year}-00001')
        self.assertEqual(n2, f'TKW-{year}-00002')

    def test_concurrent_mixed_channel_allocations_never_collide(self):
        """Simulate takeaway + dine-in + DT + POS allocating at once."""
        jobs = [
            (self.CHANNEL_TYPES[i % len(self.CHANNEL_TYPES)], i)
            for i in range(12)
        ]
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [
                executor.submit(self._allocate_and_persist, service_type, index)
                for service_type, index in jobs
            ]
            numbers = [f.result() for f in as_completed(futures)]

        self.assertEqual(len(numbers), 12)
        self.assertEqual(len(set(numbers)), 12)
        self.assertEqual(Order.objects.filter(branch=self.branch).count(), 12)
        self.assertEqual(
            OrderNumberSequence.objects.filter(branch=self.branch).count(),
            1,
        )
        year = numbers[0].split('-')[1]
        self.assertTrue(all(n.startswith(f'TKW-{year}-') for n in numbers))


class TakeawayModuleSpecTests(TakeawayOrderTestMixin, APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='spec-owner',
            email='spec-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Spec Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='spec-customer',
            email='spec-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Spec Customer',
            phone='8888888888',
        )
        self.other_owner = UserModel.objects.create_user(
            username='spec-other',
            email='spec-other@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Spec Place',
            slug='spec-place',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='spec-branch',
            name='Spec Branch',
            is_active=True,
            accepts_takeaway=True,
        )
        self.menu_item = self._create_menu_item(self.branch, price='200.00')
        self.settings_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway/settings/'
        )
        self.owner_orders_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway/orders/'
        )
        self.queue_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/takeaway/queue/'
        )
        self.create_url = '/api/orders/takeaway/'

        customer_token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {customer_token.access_token}')

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')

        other_token = RefreshToken.for_user(self.other_owner)
        self.other_client = APIClient()
        self.other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')

    def _place_order(self, **overrides):
        payload = self._order_payload(self.branch, self.menu_item, **overrides)
        return self.client.post(self.create_url, payload, format='json')

    def test_customer_places_order_on_enabled_branch(self):
        response = self._place_order()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertIn('order_number', response.data['data'])

    def test_customer_places_order_on_disabled_branch(self):
        self.owner_client.patch(self.settings_url, {'is_enabled': False}, format='json')
        response = self._place_order()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_max_active_orders_exceeded(self):
        self.owner_client.patch(
            self.settings_url,
            {'max_active_orders': 1},
            format='json',
        )
        first = self._place_order()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self._place_order()
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)

    def test_customer_cancels_pending_order(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        cancel = self.client.patch(f'/api/orders/my/{order_id}/cancel/', format='json')
        self.assertEqual(cancel.status_code, status.HTTP_200_OK)
        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.status, Order.Status.CANCELLED)

    def test_customer_cannot_cancel_accepted_order(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        status_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}'
            f'/takeaway/orders/{order_id}/status/'
        )
        accept = self.owner_client.patch(
            status_url,
            {'status': 'accepted', 'version': 0, 'prep_minutes': 15},
            format='json',
        )
        self.assertEqual(accept.status_code, status.HTTP_200_OK)
        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.status, Order.Status.ACCEPTED)
        cancel = self.client.patch(f'/api/orders/my/{order_id}/cancel/', format='json')
        self.assertEqual(cancel.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_invalid_status_transition(self):
        order_resp = self._place_order()
        order_id = order_resp.data['data']['id']
        status_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}'
            f'/takeaway/orders/{order_id}/status/'
        )
        response = self.owner_client.patch(
            status_url,
            {'status': 'picked_up', 'version': 0},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_non_owner_cannot_access_settings(self):
        response = self.other_client.get(self.settings_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_non_staff_cannot_access_queue(self):
        other_restaurant = Restaurant.objects.create(
            name='Foreign',
            slug='foreign',
            owner=self.other_owner,
            is_active=True,
        )
        other_branch = Branch.objects.create(
            restaurant=other_restaurant,
            branch_code='foreign',
            name='Foreign Branch',
            is_active=True,
            accepts_takeaway=True,
        )
        url = (
            f'/api/restaurants/my/{other_restaurant.id}/branches/{other_branch.id}/takeaway/queue/'
        )
        response = self.owner_client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_price_snapshot_unchanged_after_menu_price_change(self):
        response = self._place_order()
        order = Order.objects.get(order_number=response.data['data']['order_number'])
        original_total = order.total_amount
        self.menu_item.base_price = Decimal('999.00')
        self.menu_item.save(update_fields=['base_price'])
        order.refresh_from_db()
        self.assertEqual(order.total_amount, original_total)

    def test_tracking_endpoint_requires_owner_auth(self):
        order = Order.objects.create(
            order_number='RBSPECTRK1',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PENDING,
            subtotal=Decimal('200.00'),
            tax_amount=Decimal('10.00'),
            total_amount=Decimal('210.00'),
        )

        public_client = APIClient()
        anon = public_client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(anon.status_code, status.HTTP_401_UNAUTHORIZED)

        track = self.client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        self.assertEqual(track.data['data']['order_number'], order.order_number)
        self.assertNotIn('customer_name', track.data['data'])
        self.assertIn('items', track.data['data'])
        self.assertIn('status_logs', track.data['data'])

        other_customer = UserModel.objects.create_user(
            username='spec-track-other-cust',
            email='spec-track-other-cust@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        other_cust_client = APIClient()
        other_cust_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(other_customer).access_token}'
        )
        foreign = other_cust_client.get(f'/api/orders/track/{order.order_number}/')
        self.assertEqual(foreign.status_code, status.HTTP_404_NOT_FOUND)
