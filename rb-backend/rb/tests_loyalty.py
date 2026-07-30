"""Loyalty program: earn, redeem, expiry, admin config, audit log."""
import uuid
from decimal import Decimal
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.loyalty_config_services import ensure_loyalty_defaults, get_loyalty_program_config, get_loyalty_redemption_config
from rb.loyalty_models import (
    LoyaltyProgramConfig,
    LoyaltySettingsAuditLog,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.models import Branch, CustomerAddress, CustomerProfile, Notification, Restaurant, User
from rb.order_models import Cart, CartItem, Order
from rb.loyalty_services import expire_loyalty_points, maybe_award_loyalty_points
from rb.takeaway_services import log_order_status_change
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class LoyaltyProgramTests(APITestCase):
    def setUp(self):
        ensure_loyalty_defaults()
        owner = UserModel.objects.create_user(
            username='loyalty_owner',
            email='loyalty_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.admin = UserModel.objects.create_user(
            username='loyalty_admin',
            email='loyalty_admin@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='loyalty_customer',
            email='loyalty_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Loyalty Customer',
        )
        self.profile = CustomerProfile.objects.create(user=self.customer)
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Loyalty Kitchen',
            slug='loyalty-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='loyalty-main',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Loyalty Burger',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Main',
            city='Mumbai',
            state='MH',
            pincode='400001',
        )
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        admin_token = RefreshToken.for_user(self.admin)
        self.admin_client = APIClient()
        self.admin_client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token.access_token}')

        LoyaltyTierConfig.objects.filter(tier='silver').update(multiplier=Decimal('1.50'))

    def _cart_with_item(self, service_type='delivery'):
        Cart.objects.filter(user=self.customer).delete()
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type=service_type)
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
        return cart

    def _place_delivery_order(self, **extra):
        self._cart_with_item('delivery')
        payload = {
            'idempotency_key': str(uuid.uuid4()),
            'service_type': 'delivery',
            'payment_method': 'cash',
            'delivery_address_id': self.address.id,
            **extra,
        }
        return self.client.post('/api/orders/place/', payload, format='json')

    def test_earn_on_delivery_uses_admin_multiplier(self):
        profile = CustomerProfile.objects.get(user=self.customer)
        profile.lifetime_points_earned = 1500
        profile.save(update_fields=['lifetime_points_earned'])

        response = self._place_delivery_order()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['order_number'])

        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 30)
        self.assertEqual(earn.tier_multiplier, Decimal('1.50'))

        profile.refresh_from_db()
        self.assertEqual(profile.lifetime_points_earned, 1530)
        self.assertEqual(profile.loyalty_points, 30)

    def test_tier_does_not_downgrade_after_redemption(self):
        profile = CustomerProfile.objects.get(user=self.customer)
        profile.lifetime_points_earned = 2500
        profile.save(update_fields=['lifetime_points_earned'])

        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=500,
            points_remaining=500,
        )
        profile.loyalty_points = 500
        profile.save(update_fields=['loyalty_points'])

        response = self._place_delivery_order(loyalty_points_to_redeem=100)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        profile.refresh_from_db()
        self.assertEqual(profile.lifetime_points_earned, 2500)
        self.assertEqual(profile.loyalty_tier, CustomerProfile.LoyaltyTier.GOLD)

    def test_redemption_respects_live_config_limits(self):
        redemption = get_loyalty_redemption_config()
        redemption.min_redeem_points = 100
        redemption.redeem_increment = 50
        redemption.max_redeem_percent_of_order = Decimal('0.5000')
        redemption.save()

        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=200,
            points_remaining=200,
        )
        CustomerProfile.objects.filter(user=self.customer).update(loyalty_points=200)
        self._cart_with_item('delivery')

        low = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
                'loyalty_points_to_redeem': 50,
            },
            format='json',
        )
        self.assertEqual(low.status_code, status.HTTP_400_BAD_REQUEST)

        over_cap = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
                'loyalty_points_to_redeem': 200,
            },
            format='json',
        )
        self.assertEqual(over_cap.status_code, status.HTTP_400_BAD_REQUEST)

        redemption.min_redeem_points = 150
        redemption.save()
        self._cart_with_item('delivery')
        below_new_min = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
                'loyalty_points_to_redeem': 100,
            },
            format='json',
        )
        self.assertEqual(below_new_min.status_code, status.HTTP_400_BAD_REQUEST)

    def test_redemption_idempotent_on_checkout_retry(self):
        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=200,
            points_remaining=200,
        )
        CustomerProfile.objects.filter(user=self.customer).update(loyalty_points=200)
        self._cart_with_item('delivery')
        key = 'loyalty-idem-key-001'
        payload = {
            'idempotency_key': key,
            'service_type': 'delivery',
            'payment_method': 'cash',
            'delivery_address_id': self.address.id,
            'loyalty_points_to_redeem': 100,
        }
        first = self.client.post('/api/orders/place/', payload, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        second = self.client.post('/api/orders/place/', payload, format='json')
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data['order_number'], second.data['order_number'])
        self.assertEqual(
            LoyaltyTransaction.objects.filter(
                user=self.customer,
                transaction_type=LoyaltyTransaction.Type.REDEEM,
                idempotency_key=key,
            ).count(),
            1,
        )
        profile = CustomerProfile.objects.get(user=self.customer)
        self.assertEqual(profile.loyalty_points, 100)

    def test_expiry_job_fifo_respects_config_duration(self):
        old = timezone.now() - timedelta(days=400)
        lot1 = LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=120,
            points_remaining=120,
        )
        lot2 = LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=80,
            points_remaining=80,
        )
        LoyaltyTransaction.objects.filter(pk=lot1.pk).update(created_at=old)
        CustomerProfile.objects.filter(user=self.customer).update(loyalty_points=200)

        expired = expire_loyalty_points()
        self.assertEqual(expired, 120)

        lot1.refresh_from_db()
        lot2.refresh_from_db()
        self.assertEqual(lot1.points_remaining, 0)
        self.assertEqual(lot2.points_remaining, 80)

        profile = CustomerProfile.objects.get(user=self.customer)
        self.assertEqual(profile.loyalty_points, 80)

    def test_admin_multiplier_change_affects_future_earn_only(self):
        profile = CustomerProfile.objects.get(user=self.customer)
        profile.lifetime_points_earned = 0
        profile.save(update_fields=['lifetime_points_earned'])

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)
        first_earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(first_earn.points, 20)

        LoyaltyTierConfig.objects.filter(tier='bronze').update(multiplier=Decimal('2.00'))

        response2 = self._place_delivery_order()
        order2 = Order.objects.get(order_number=response2.data['order_number'])
        log_order_status_change(order2, order2.status, Order.Status.DELIVERED, changed_by=self.customer)
        second_earn = LoyaltyTransaction.objects.get(order=order2, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(second_earn.points, 40)
        first_earn.refresh_from_db()
        self.assertEqual(first_earn.points, 20)

    def test_program_disabled_blocks_earn(self):
        program = get_loyalty_program_config()
        program.is_enabled = False
        program.save(update_fields=['is_enabled'])

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)
        self.assertFalse(
            LoyaltyTransaction.objects.filter(
                order=order,
                transaction_type=LoyaltyTransaction.Type.EARN,
            ).exists()
        )

    def test_program_disabled_blocks_redemption_at_checkout(self):
        program = get_loyalty_program_config()
        program.is_enabled = False
        program.save(update_fields=['is_enabled'])

        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=200,
            points_remaining=200,
        )
        CustomerProfile.objects.filter(user=self.customer).update(loyalty_points=200)
        self._cart_with_item('delivery')

        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
                'loyalty_points_to_redeem': 100,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        error_text = str(response.data)
        self.assertIn('disabled', error_text.lower())
        self.assertEqual(
            LoyaltyTransaction.objects.filter(
                user=self.customer,
                transaction_type=LoyaltyTransaction.Type.REDEEM,
            ).count(),
            0,
        )

        config_response = self.client.get('/api/loyalty/config/')
        self.assertEqual(config_response.status_code, status.HTTP_200_OK)
        self.assertFalse(config_response.data['is_enabled'])

    def test_admin_settings_change_writes_audit_log(self):
        response = self.admin_client.patch(
            '/api/admin/loyalty/settings/',
            {
                'redemption': {'min_redeem_points': 120},
                'program': {'points_per_currency_unit': '12.00'},
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        fields = set(LoyaltySettingsAuditLog.objects.values_list('field_name', flat=True))
        self.assertIn('min_redeem_points', fields)
        self.assertIn('points_per_currency_unit', fields)
        self.assertGreaterEqual(LoyaltySettingsAuditLog.objects.count(), 2)

    def test_reporting_metrics_liability(self):
        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=250,
            points_remaining=250,
        )
        response = self.admin_client.get('/api/admin/loyalty/settings/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['metrics']['total_points_outstanding'], 250)
        self.assertEqual(response.data['metrics']['liability_inr'], '250.00')

    def test_customer_config_endpoint_returns_live_redemption_rules(self):
        redemption = get_loyalty_redemption_config()
        redemption.min_redeem_points = 125
        redemption.save(update_fields=['min_redeem_points'])

        response = self.client.get('/api/loyalty/config/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['min_redeem_points'], 125)

    def test_earn_creates_notification(self):
        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        notification = Notification.objects.filter(
            user=self.customer,
            type=Notification.NotificationType.LOYALTY_POINTS_EARNED,
        ).latest('created_at')
        self.assertIn('earned', notification.message.lower())
        self.assertIn(order.order_number, notification.message)

    def test_tier_upgrade_creates_notification(self):
        profile = CustomerProfile.objects.get(user=self.customer)
        profile.lifetime_points_earned = 990
        profile.save(update_fields=['lifetime_points_earned'])

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        self.assertTrue(
            Notification.objects.filter(
                user=self.customer,
                type=Notification.NotificationType.LOYALTY_TIER_UPGRADED,
            ).exists()
        )

    def test_redeem_creates_notification(self):
        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=200,
            points_remaining=200,
        )
        CustomerProfile.objects.filter(user=self.customer).update(loyalty_points=200)
        response = self._place_delivery_order(loyalty_points_to_redeem=100)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        notification = Notification.objects.filter(
            user=self.customer,
            type=Notification.NotificationType.LOYALTY_POINTS_REDEEMED,
        ).latest('created_at')
        self.assertIn('100 points', notification.message)
        self.assertIn('₹100', notification.message)

    def test_max_points_per_order_cap(self):
        program = get_loyalty_program_config()
        program.max_points_per_order = 15
        program.save(update_fields=['max_points_per_order'])

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 15)
        self.assertEqual(earn.points_before_cap, 20)
        self.assertEqual(earn.cap_applied, 'per_order')

    def test_max_points_per_day_cap(self):
        program = get_loyalty_program_config()
        program.max_points_per_day = 25
        program.save(update_fields=['max_points_per_day'])

        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=20,
            points_remaining=20,
        )

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 5)
        self.assertEqual(earn.points_before_cap, 20)
        self.assertEqual(earn.cap_applied, 'per_day')

    def test_abuse_caps_default_to_no_limit(self):
        program = get_loyalty_program_config()
        self.assertEqual(program.max_points_per_order, 0)
        self.assertEqual(program.max_points_per_day, 0)

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 20)
        self.assertIsNone(earn.points_before_cap)
        self.assertEqual(earn.cap_applied, '')
