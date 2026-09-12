from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.platform_models import PlatformSettings
from rb.saas_billing_models import (
    AddonModule,
    BranchAddonSubscription,
    Invoice,
    PricingOffer,
    RestaurantSubscription,
    SubscriptionPlan,
)
from rb.saas_billing_services import (
    calculate_invoice_for_restaurant,
    compute_mid_cycle_proration,
    create_trial_subscription,
    get_subscription_access_payload,
    redeem_coupon,
)
from rb.saas_razorpay import handle_saas_razorpay_webhook_event

UserModel = get_user_model()


class SaasInvoiceCalculationTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        settings = PlatformSettings.get_solo()
        settings.gst_percent = Decimal('5.00')
        settings.save()

        self.owner = UserModel.objects.create_user(
            username='saas-owner',
            email='saas-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='SaaS Rest',
            slug='saas-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch_a = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='saas-a',
            name='Branch A',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        self.branch_b = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='saas-b',
            name='Branch B',
            city='Pune',
            is_active=True,
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Growth Invoice Test',
            tier='inv_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
            included_kiosk=1,
        )
        self.kiosk, _ = AddonModule.objects.get_or_create(
            code='kiosk',
            defaults={
                'name': 'Kiosk',
                'billing_unit': 'per_device',
                'price_monthly': Decimal('500.00'),
                'price_annual': Decimal('5000.00'),
            },
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.plan = self.plan
        self.sub.billing_cycle = RestaurantSubscription.BillingCycle.MONTHLY
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        self.sub.save()

        BranchAddonSubscription.objects.create(
            branch=self.branch_a,
            addon=self.kiosk,
            quantity=2,
            is_active=True,
        )

    def test_calculate_invoice_plan_and_addon_with_gst(self):
        now = timezone.now()
        calc = calculate_invoice_for_restaurant(
            self.restaurant,
            now,
            now + timedelta(days=30),
            billing_cycle='monthly',
        )
        # 2 branches × 2000 = 4000 plan; kiosk 2 total, 1 included → 1 billable × unit
        kiosk_unit = self.kiosk.price_monthly
        expected_subtotal = Decimal('4000.00') + kiosk_unit
        self.assertEqual(calc.subtotal, expected_subtotal)
        self.assertEqual(calc.gst_amount, (expected_subtotal * Decimal('0.05')).quantize(Decimal('0.01')))
        self.assertEqual(calc.grand_total, expected_subtotal + calc.gst_amount)
        self.assertTrue(any(li.item_type == 'plan' for li in calc.line_items))
        self.assertTrue(any(li.item_type == 'addon' for li in calc.line_items))

    def test_device_addon_within_plan_included_is_free(self):
        self.plan.included_kiosk = 2
        self.plan.save(update_fields=['included_kiosk', 'updated_at'])
        now = timezone.now()
        calc = calculate_invoice_for_restaurant(
            self.restaurant,
            now,
            now + timedelta(days=30),
            billing_cycle='monthly',
        )
        self.assertEqual(calc.subtotal, Decimal('4000.00'))
        self.assertFalse(any(li.item_type == 'addon' for li in calc.line_items))

    def test_plan_upgrade_recalculates_billable_without_qty_change(self):
        self.plan.included_kiosk = 1
        self.plan.save(update_fields=['included_kiosk', 'updated_at'])
        growth = SubscriptionPlan.objects.create(
            name='Growth Plus',
            tier='inv_gplus',
            price_monthly_per_branch=Decimal('3000.00'),
            price_annual_per_branch=Decimal('30000.00'),
            included_kiosk=2,
        )
        now = timezone.now()
        starter_calc = calculate_invoice_for_restaurant(
            self.restaurant, now, now + timedelta(days=30), plan_override=self.plan
        )
        growth_calc = calculate_invoice_for_restaurant(
            self.restaurant, now, now + timedelta(days=30), plan_override=growth
        )
        self.assertEqual(starter_calc.addon_portion, self.kiosk.price_monthly)
        self.assertEqual(growth_calc.addon_portion, Decimal('0.00'))

    def test_percentage_offer_and_coupon(self):
        offer = PricingOffer.objects.create(
            name='10% off all',
            applies_to='all',
            discount_type='percentage',
            discount_value=Decimal('10'),
            valid_from=timezone.now() - timedelta(days=1),
            valid_to=timezone.now() + timedelta(days=30),
            coupon_code='SAVE10',
            is_active=True,
        )
        redeem_coupon(self.restaurant, 'SAVE10')
        now = timezone.now()
        calc = calculate_invoice_for_restaurant(self.restaurant, now, now + timedelta(days=30))
        self.assertGreater(calc.discount_total, Decimal('0.00'))
        self.assertTrue(offer.is_valid_now())

    def test_plan_quotes_reflect_auto_offer_discount(self):
        offer = PricingOffer.objects.create(
            name='20% launch',
            applies_to='all',
            discount_type='percentage',
            discount_value=Decimal('20'),
            valid_from=timezone.now() - timedelta(days=1),
            valid_to=timezone.now() + timedelta(days=30),
            is_active=True,
        )
        self.owner = UserModel.objects.create_user(
            username='quotes-owner',
            email='quotes@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        restaurant = Restaurant.objects.create(
            name='Quotes Rest',
            slug='quotes-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=restaurant,
            branch_code='quotes-main',
            name='Main',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        plan = SubscriptionPlan.objects.create(
            name='Quotes Growth',
            tier='quotes_growth',
            price_monthly_per_branch=Decimal('1000.00'),
            price_annual_per_branch=Decimal('10000.00'),
        )
        token = RefreshToken.for_user(self.owner)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        response = client.get(
            f'/api/restaurants/my/{restaurant.id}/saas/plan-quotes/',
            {'billing_cycle': 'monthly'},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertTrue(any(o['id'] == offer.id for o in data['auto_offers']))
        quote = next(q for q in data['quotes'] if q['plan_id'] == plan.id)
        self.assertTrue(quote['has_discount'])
        self.assertEqual(quote['unit_price_after_discount'], '800.00')

    def test_plan_timed_free_period_zeros_charges(self):
        offer = PricingOffer.objects.create(
            name='3 months free plan',
            applies_to='plan',
            plan=self.plan,
            discount_type='percentage',
            discount_value=Decimal('0'),
            valid_from=timezone.now() - timedelta(days=1),
            valid_to=timezone.now() + timedelta(days=365),
            free_duration_months=3,
            is_active=True,
        )
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        self.sub.current_period_start = timezone.now() - timedelta(days=5)
        self.sub.current_period_end = timezone.now() + timedelta(days=25)
        self.sub.save()
        now = timezone.now()
        calc = calculate_invoice_for_restaurant(
            self.restaurant,
            now,
            now + timedelta(days=30),
            billing_cycle='monthly',
        )
        self.assertEqual(calc.plan_portion, Decimal('0.00'))
        self.assertEqual(calc.discount_total, Decimal('4000.00'))
        self.assertTrue(any('free promotional period' in li.description for li in calc.line_items))

    def test_addon_timed_free_days(self):
        offer = PricingOffer.objects.create(
            name='14 days free kiosk',
            applies_to='addon',
            addon=self.kiosk,
            discount_type='percentage',
            discount_value=Decimal('0'),
            valid_from=timezone.now() - timedelta(days=1),
            valid_to=timezone.now() + timedelta(days=365),
            free_duration_days=14,
            is_active=True,
        )
        bas = BranchAddonSubscription.objects.get(branch=self.branch_a, addon=self.kiosk)
        bas.activated_at = timezone.now() - timedelta(days=3)
        bas.save(update_fields=['activated_at'])
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        self.sub.save()
        now = timezone.now()
        calc = calculate_invoice_for_restaurant(
            self.restaurant,
            now,
            now + timedelta(days=30),
            billing_cycle='monthly',
        )
        self.assertEqual(calc.addon_portion, Decimal('0.00'))
        self.assertTrue(offer.id)  # offer wired

    def test_proration_formula(self):
        now = timezone.now()
        start = now - timedelta(days=10)
        end = now + timedelta(days=20)
        # 20 remaining / 30 total * 500 = ~333.33
        amount = compute_mid_cycle_proration(
            unit_price=Decimal('500'),
            quantity=1,
            period_start=start,
            period_end=end,
            activated_at=now,
        )
        self.assertEqual(amount, Decimal('333.33'))

    def test_trial_has_no_plan(self):
        other = Restaurant.objects.create(
            name='Trial Only',
            slug='trial-only',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        sub = create_trial_subscription(other)
        self.assertEqual(sub.status, 'trial')
        self.assertIsNone(sub.plan_id)
        self.assertIsNotNone(sub.trial_ends_at)

    def test_trial_length_reads_saas_billing_config(self):
        from rb.saas_billing_models import SaaSBillingConfig

        config = SaaSBillingConfig.get_solo()
        config.trial_period_days = 21
        config.save()

        other = Restaurant.objects.create(
            name='Trial Configured',
            slug='trial-configured',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        before = timezone.now()
        sub = create_trial_subscription(other)
        delta_days = (sub.trial_ends_at - before).total_seconds() / 86400
        self.assertGreaterEqual(delta_days, 20.9)
        self.assertLessEqual(delta_days, 21.1)

    def test_trial_disabled_starts_pending_activation_without_plan(self):
        from rb.saas_billing_models import SaaSBillingConfig

        config = SaaSBillingConfig.get_solo()
        config.trial_enabled = False
        config.save()

        other = Restaurant.objects.create(
            name='No Trial',
            slug='no-trial',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        sub = create_trial_subscription(other)
        self.assertEqual(sub.status, RestaurantSubscription.Status.PENDING_ACTIVATION)
        self.assertIsNone(sub.plan_id)
        self.assertIsNone(sub.trial_ends_at)

        access = get_subscription_access_payload(other)
        self.assertTrue(access['needs_plan_selection'])
        self.assertFalse(access['live_ops_allowed'])

        config.trial_enabled = True
        config.save()

    def test_pending_activation_with_plan_blocks_live_ops(self):
        other = Restaurant.objects.create(
            name='Pending With Plan',
            slug='pending-with-plan',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        sub = create_trial_subscription(other)
        sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        sub.plan = self.plan
        sub.save(update_fields=['status', 'plan', 'updated_at'])

        access = get_subscription_access_payload(other)
        self.assertFalse(access['needs_plan_selection'])
        self.assertFalse(access['live_ops_allowed'])


class SaasLiveOpsAllowedRootTests(TestCase):
    """Read-time live_ops_allowed: expired trial + missing subscription fail closed."""

    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-liveops-owner',
            email='saas-liveops@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='LiveOps Rest',
            slug='liveops-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )

    def test_expired_trial_denied_before_cron_flips_status(self):
        from rb.saas_billing_services import restaurant_saas_live_ops_allowed

        sub = create_trial_subscription(self.restaurant)
        self.assertEqual(sub.status, RestaurantSubscription.Status.TRIAL)
        sub.trial_ends_at = timezone.now() - timedelta(hours=1)
        sub.save(update_fields=['trial_ends_at', 'updated_at'])

        sub.refresh_from_db()
        self.assertEqual(sub.status, RestaurantSubscription.Status.TRIAL)
        self.assertFalse(sub.live_ops_allowed)
        self.assertFalse(restaurant_saas_live_ops_allowed(self.restaurant))
        access = get_subscription_access_payload(self.restaurant)
        self.assertFalse(access['live_ops_allowed'])

    def test_active_trial_still_allows_live_ops(self):
        from rb.saas_billing_services import restaurant_saas_live_ops_allowed

        sub = create_trial_subscription(self.restaurant)
        sub.trial_ends_at = timezone.now() + timedelta(days=7)
        sub.save(update_fields=['trial_ends_at', 'updated_at'])

        self.assertTrue(sub.live_ops_allowed)
        self.assertTrue(restaurant_saas_live_ops_allowed(self.restaurant))

    def test_missing_subscription_row_fails_closed(self):
        from rb.saas_billing_services import restaurant_saas_live_ops_allowed

        other = Restaurant.objects.create(
            name='No Sub Rest',
            slug='no-sub-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.assertFalse(RestaurantSubscription.objects.filter(restaurant=other).exists())
        self.assertFalse(restaurant_saas_live_ops_allowed(other))
        access = get_subscription_access_payload(other)
        self.assertFalse(access['live_ops_allowed'])
        self.assertTrue(access['needs_plan_selection'])


class SaasCancelAtPeriodEndTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-cancel-owner',
            email='saas-cancel@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Cancel Rest',
            slug='cancel-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Cancel Growth',
            tier='cancel_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.plan = self.plan
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        now = timezone.now()
        self.sub.current_period_start = now
        self.sub.current_period_end = now + timedelta(days=20)
        self.sub.next_billing_date = self.sub.current_period_end
        self.sub.save()

    def test_schedule_cancel_keeps_active_and_write_allowed(self):
        from rb.saas_billing_services import schedule_cancel_at_period_end

        sub = schedule_cancel_at_period_end(self.sub)
        sub.refresh_from_db()
        self.assertEqual(sub.status, RestaurantSubscription.Status.ACTIVE)
        self.assertTrue(sub.cancel_at_period_end)
        self.assertFalse(sub.auto_renew)
        self.assertTrue(sub.is_write_allowed)
        self.assertTrue(sub.live_ops_allowed)

    def test_finalize_pending_cancellations_after_period_end(self):
        from rb.saas_billing_services import finalize_pending_cancellations, schedule_cancel_at_period_end

        schedule_cancel_at_period_end(self.sub)
        self.sub.current_period_end = timezone.now() - timedelta(hours=1)
        self.sub.save(update_fields=['current_period_end', 'updated_at'])

        count = finalize_pending_cancellations()
        self.assertEqual(count, 1)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.status, RestaurantSubscription.Status.CANCELLED)
        self.assertFalse(self.sub.cancel_at_period_end)
        self.assertFalse(self.sub.is_write_allowed)
        self.assertFalse(self.sub.live_ops_allowed)

    def test_reactivate_scheduled_cancellation(self):
        from rb.saas_billing_services import (
            reactivate_scheduled_cancellation,
            schedule_cancel_at_period_end,
        )

        schedule_cancel_at_period_end(self.sub)
        sub = reactivate_scheduled_cancellation(self.sub)
        sub.refresh_from_db()
        self.assertFalse(sub.cancel_at_period_end)
        self.assertTrue(sub.auto_renew)
        self.assertEqual(sub.status, RestaurantSubscription.Status.ACTIVE)


class SaasActivationWebhookTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-webhook-owner',
            email='saas-webhook@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Webhook Rest',
            slug='webhook-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Growth Webhook',
            tier='webhook_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
        )

    def test_mandate_webhook_activates_pending_subscription(self):
        sub = create_trial_subscription(self.restaurant)
        sub.plan = self.plan
        sub.billing_cycle = RestaurantSubscription.BillingCycle.MONTHLY
        sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        sub.save()

        event = {
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_saas_test',
                        'order_id': 'order_saas_test',
                    }
                }
            },
        }

        with patch('rb.saas_razorpay.fetch_razorpay_order') as mock_fetch:
            mock_fetch.return_value = {
                'notes': {
                    'restaurant_id': str(self.restaurant.id),
                    'kind': 'saas_mandate',
                }
            }
            handled = handle_saas_razorpay_webhook_event(event)

        self.assertTrue(handled)
        sub.refresh_from_db()
        self.assertEqual(sub.status, RestaurantSubscription.Status.ACTIVE)
        self.assertEqual(sub.razorpay_mandate_id, 'pay_saas_test')
        self.assertIsNotNone(sub.current_period_start)

    def test_mandate_webhook_ignores_non_saas_orders(self):
        event = {
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_other',
                        'order_id': 'order_other',
                    }
                }
            },
        }

        with patch('rb.saas_razorpay.fetch_razorpay_order') as mock_fetch:
            mock_fetch.return_value = {'notes': {'kind': 'kiosk'}}
            handled = handle_saas_razorpay_webhook_event(event)

        self.assertFalse(handled)


class SaasConfirmActivationTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-confirm-owner',
            email='saas-confirm@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Confirm Rest',
            slug='confirm-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Confirm Growth',
            tier='confirm_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.plan = self.plan
        self.sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        self.sub.razorpay_subscription_id = 'sub_test_confirm'
        self.sub.save()
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    @patch('rb.saas_billing_views.saas_razorpay_payments_enabled', return_value=True)
    @patch('rb.saas_billing_views.get_manual_offline_billing', return_value=False)
    @patch('rb.saas_billing_views.verify_saas_mandate_payment', return_value=(False, 'Invalid payment signature.'))
    def test_confirm_activation_rejects_unverified_payment(self, *_mocks):
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/saas/confirm-activation/',
            {'razorpay_payment_id': 'pay_bad', 'razorpay_order_id': 'order_bad'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.status, RestaurantSubscription.Status.PENDING_ACTIVATION)


class SaasWriteLockTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-write-owner',
            email='saas-write@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Write Lock Rest',
            slug='write-lock-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.status = RestaurantSubscription.Status.CANCELLED
        self.sub.save()
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_cancelled_blocks_staff_create(self):
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/staff/',
            {'username': 'new-staff', 'password': 'Password123!', 'full_name': 'New Staff'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class SaasActivateSubscriptionTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-activate-owner',
            email='saas-activate@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Activate Rest',
            slug='activate-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='activate-main',
            name='Main',
            city='Pune',
            is_active=True,
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Activate Growth',
            tier='activate_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
            razorpay_plan_id_monthly='plan_monthly_test',
        )
        create_trial_subscription(self.restaurant)
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    @patch('rb.saas_billing_views.saas_online_billing_required', return_value=True)
    @patch('rb.saas_billing_views.saas_razorpay_payments_enabled', return_value=True)
    @patch('rb.saas_billing_views.get_manual_offline_billing', return_value=False)
    @patch('rb.saas_billing_views.create_saas_subscription')
    @patch('rb.saas_billing_views.create_mandate_order')
    @patch('rb.saas_billing_views.create_saas_customer', return_value='cust_test')
    @patch('rb.saas_billing_views.ensure_razorpay_plans_for_subscription_plan')
    def test_activate_creates_razorpay_subscription_id(
        self,
        _ensure_plans,
        _create_customer,
        mock_mandate,
        mock_subscription,
        *_mocks,
    ):
        mock_mandate.return_value = {'id': 'order_test', 'amount': 100, 'currency': 'INR'}
        mock_subscription.return_value = {'id': 'sub_activate_test'}

        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/saas/activate/',
            {'plan_id': self.plan.id, 'billing_cycle': 'monthly'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        sub = RestaurantSubscription.objects.get(restaurant=self.restaurant)
        self.assertEqual(sub.razorpay_subscription_id, 'sub_activate_test')
        self.assertEqual(response.data['data']['razorpay_subscription']['id'], 'sub_activate_test')

    @patch('rb.saas_billing_views.saas_online_billing_required', return_value=True)
    @patch('rb.saas_billing_views.saas_razorpay_payments_enabled', return_value=True)
    @patch('rb.saas_billing_views.get_manual_offline_billing', return_value=False)
    @patch('rb.saas_billing_views.create_saas_subscription')
    @patch('rb.saas_billing_views.create_mandate_order')
    @patch('rb.saas_billing_views.create_saas_customer', return_value='cust_owner_phone')
    @patch('rb.saas_billing_views.ensure_razorpay_plans_for_subscription_plan')
    def test_activate_checkout_prefill_uses_authenticated_owner_phone(
        self,
        _ensure_plans,
        mock_create_customer,
        mock_mandate,
        mock_subscription,
        *_mocks,
    ):
        self.owner.phone = '9694943194'
        self.owner.full_name = 'Owner One'
        self.owner.save(update_fields=['phone', 'full_name'])
        mock_mandate.return_value = {'id': 'order_prefill', 'amount': 100, 'currency': 'INR'}
        mock_subscription.return_value = {'id': 'sub_prefill'}

        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/saas/activate/',
            {'plan_id': self.plan.id, 'billing_cycle': 'monthly'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        prefill = response.data['data']['checkout_prefill']
        self.assertEqual(prefill['contact'], '+919694943194')
        self.assertEqual(prefill['email'], self.owner.email)
        self.assertEqual(prefill['name'], 'Owner One')
        mock_create_customer.assert_called_once()
        customer_kwargs = mock_create_customer.call_args.kwargs
        self.assertEqual(customer_kwargs['contact'], '+919694943194')
        self.assertEqual(customer_kwargs['email'], self.owner.email)
        mock_mandate.assert_called_once()
        self.assertEqual(mock_mandate.call_args.kwargs.get('customer_id'), 'cust_owner_phone')

    @patch('rb.saas_billing_views.saas_online_billing_required', return_value=True)
    @patch('rb.saas_billing_views.saas_razorpay_payments_enabled', return_value=True)
    @patch('rb.saas_billing_views.get_manual_offline_billing', return_value=False)
    @patch('rb.saas_billing_views.create_saas_subscription')
    @patch('rb.saas_billing_views.create_mandate_order')
    @patch('rb.saas_billing_views.create_saas_customer', return_value='cust_b')
    @patch('rb.saas_billing_views.ensure_razorpay_plans_for_subscription_plan')
    def test_activate_prefill_follows_owner_phone_update_not_stale_value(
        self,
        _ensure_plans,
        mock_create_customer,
        mock_mandate,
        mock_subscription,
        *_mocks,
    ):
        """Existing razorpay_customer_id must still return CURRENT owner phone in prefill."""
        sub = RestaurantSubscription.objects.get(restaurant=self.restaurant)
        sub.razorpay_customer_id = 'cust_existing'
        sub.save(update_fields=['razorpay_customer_id', 'updated_at'])

        self.owner.phone = '9012345678'
        self.owner.save(update_fields=['phone'])
        mock_mandate.return_value = {'id': 'order_fresh', 'amount': 100, 'currency': 'INR'}
        mock_subscription.return_value = {'id': 'sub_fresh'}

        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/saas/activate/',
            {'plan_id': self.plan.id, 'billing_cycle': 'monthly'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['data']['checkout_prefill']['contact'], '+919012345678')
        # Customer already existed — do not recreate with stale empty restaurant.phone.
        mock_create_customer.assert_not_called()

    @patch('rb.saas_billing_views.get_razorpay_key_id', return_value='rzp_test_key')
    @patch('rb.saas_billing_views.create_mandate_order')
    def test_payment_method_update_prefill_is_owner_phone(self, mock_mandate, _key):
        sub = RestaurantSubscription.objects.get(restaurant=self.restaurant)
        sub.status = RestaurantSubscription.Status.ACTIVE
        sub.plan = self.plan
        sub.razorpay_customer_id = 'cust_pm'
        sub.save(update_fields=['status', 'plan', 'razorpay_customer_id', 'updated_at'])
        self.owner.phone = '9876501234'
        self.owner.save(update_fields=['phone'])
        mock_mandate.return_value = {'id': 'order_pm', 'amount': 100, 'currency': 'INR'}

        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/saas/payment-method/update/',
            {'action': 'init'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['data']['checkout_prefill']['contact'], '+919876501234')


class SaasCheckoutPrefillIsolationTests(APITestCase):
    """Two owners in the same browser session must never share checkout contact."""

    def setUp(self):
        PlatformSettings.get_solo()
        self.plan = SubscriptionPlan.objects.create(
            name='Isolation Plan',
            tier='isolation_plan',
            price_monthly_per_branch=Decimal('1000.00'),
            price_annual_per_branch=Decimal('10000.00'),
            razorpay_plan_id_monthly='plan_iso',
        )

    def _owner_client(self, username, email, phone):
        owner = UserModel.objects.create_user(
            username=username,
            email=email,
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            phone=phone,
            full_name=username,
        )
        restaurant = Restaurant.objects.create(
            name=f'Rest {username}',
            slug=f'rest-{username}',
            owner=owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=restaurant,
            branch_code=f'br-{username}',
            name='Main',
            city='Pune',
            is_active=True,
        )
        create_trial_subscription(restaurant)
        client = APIClient()
        token = RefreshToken.for_user(owner)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        return owner, restaurant, client

    @patch('rb.saas_billing_views.saas_online_billing_required', return_value=True)
    @patch('rb.saas_billing_views.saas_razorpay_payments_enabled', return_value=True)
    @patch('rb.saas_billing_views.get_manual_offline_billing', return_value=False)
    @patch('rb.saas_billing_views.create_saas_subscription', return_value={'id': 'sub_iso'})
    @patch('rb.saas_billing_views.create_mandate_order', return_value={'id': 'ord_iso', 'amount': 100})
    @patch('rb.saas_billing_views.create_saas_customer', return_value='cust_iso')
    @patch('rb.saas_billing_views.ensure_razorpay_plans_for_subscription_plan')
    def test_two_owners_get_distinct_checkout_contacts(self, *_mocks):
        _owner_a, rest_a, client_a = self._owner_client('iso-a', 'iso-a@ex.com', '9111111111')
        _owner_b, rest_b, client_b = self._owner_client('iso-b', 'iso-b@ex.com', '9222222222')

        res_a = client_a.post(
            f'/api/restaurants/my/{rest_a.id}/saas/activate/',
            {'plan_id': self.plan.id, 'billing_cycle': 'monthly'},
            format='json',
        )
        res_b = client_b.post(
            f'/api/restaurants/my/{rest_b.id}/saas/activate/',
            {'plan_id': self.plan.id, 'billing_cycle': 'monthly'},
            format='json',
        )
        self.assertEqual(res_a.status_code, status.HTTP_200_OK, res_a.data)
        self.assertEqual(res_b.status_code, status.HTTP_200_OK, res_b.data)
        self.assertEqual(res_a.data['data']['checkout_prefill']['contact'], '+919111111111')
        self.assertEqual(res_b.data['data']['checkout_prefill']['contact'], '+919222222222')
        self.assertNotEqual(
            res_a.data['data']['checkout_prefill']['contact'],
            res_b.data['data']['checkout_prefill']['contact'],
        )


class SaasLiveOpsApiEnforcementTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-liveops-owner',
            email='saas-liveops@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='LiveOps Rest',
            slug='liveops-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='liveops-main',
            name='Main',
            city='Pune',
            is_active=True,
        )
        self.plan = SubscriptionPlan.objects.create(
            name='LiveOps Growth',
            tier='liveops_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.plan = self.plan
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def _assert_live_orders_denied(self):
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/live-orders/',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pending_activation_blocks_live_orders_api(self):
        self.sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        self.sub.save()
        self._assert_live_orders_denied()

    def test_past_due_blocks_live_orders_api(self):
        self.sub.status = RestaurantSubscription.Status.PAST_DUE
        self.sub.save()
        self._assert_live_orders_denied()

    def test_cancelled_blocks_live_orders_api(self):
        self.sub.status = RestaurantSubscription.Status.CANCELLED
        self.sub.save()
        self._assert_live_orders_denied()

    def test_active_allows_live_orders_api(self):
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        self.sub.save()
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/live-orders/',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class SaasDailyBillingPartialPaymentTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        settings = PlatformSettings.get_solo()
        settings.gst_percent = Decimal('5.00')
        settings.save()

        self.owner = UserModel.objects.create_user(
            username='saas-bill-owner',
            email='saas-bill@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Bill Rest',
            slug='bill-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='bill-a',
            name='Branch A',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        self.plan = SubscriptionPlan.objects.create(
            name='Bill Growth',
            tier='bill_growth',
            price_monthly_per_branch=Decimal('2000.00'),
            price_annual_per_branch=Decimal('20000.00'),
            included_kiosk=0,
        )
        self.kiosk, _ = AddonModule.objects.get_or_create(
            code='kiosk',
            defaults={
                'name': 'Kiosk',
                'billing_unit': 'per_device',
                'price_monthly': Decimal('500.00'),
                'price_annual': Decimal('5000.00'),
            },
        )
        now = timezone.now()
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.plan = self.plan
        self.sub.status = RestaurantSubscription.Status.ACTIVE
        self.sub.billing_cycle = RestaurantSubscription.BillingCycle.MONTHLY
        self.sub.razorpay_subscription_id = 'sub_daily_test'
        self.sub.current_period_start = now - timedelta(days=30)
        self.sub.current_period_end = now - timedelta(days=1)
        self.sub.next_billing_date = now - timedelta(days=1)
        self.sub.save()
        BranchAddonSubscription.objects.create(
            branch=self.branch,
            addon=self.kiosk,
            quantity=1,
            is_active=True,
        )

    @patch('rb.management.commands.run_daily_billing.payment_link_is_paid', return_value=False)
    @patch('rb.management.commands.run_daily_billing.create_addon_payment_link')
    @patch(
        'rb.management.commands.run_daily_billing.reconcile_subscription_renewal_charge',
        return_value=(True, 'pay_base_ok'),
    )
    def test_unpaid_addon_with_confirmed_base_marks_past_due(self, _mock_reconcile, mock_link, _mock_paid):
        from django.core.management import call_command

        mock_link.return_value = {'id': 'plink_unpaid', 'short_url': 'https://rzp.io/unpaid'}
        call_command('run_daily_billing')
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.status, RestaurantSubscription.Status.PAST_DUE)

    @patch('rb.saas_razorpay.create_addon_payment_link')
    @patch(
        'rb.management.commands.run_daily_billing.reconcile_subscription_renewal_charge',
        return_value=(False, ''),
    )
    def test_failed_plan_charge_creates_restaurant_pay_link(self, _mock_reconcile, mock_link):
        from django.core.management import call_command

        mock_link.return_value = {'id': 'plink_full', 'short_url': 'https://rzp.io/full'}
        BranchAddonSubscription.objects.filter(branch=self.branch).delete()
        call_command('run_daily_billing')
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.status, RestaurantSubscription.Status.PAST_DUE)
        invoice = Invoice.objects.filter(restaurant=self.restaurant, status=Invoice.Status.OPEN).first()
        self.assertIsNotNone(invoice)
        self.assertEqual(invoice.razorpay_addon_order_id, 'plink_full')
        self.assertEqual(invoice.razorpay_addon_payment_link, 'https://rzp.io/full')
        self.assertGreaterEqual(invoice.period_start, self.sub.current_period_end)

    def test_persist_invoice_reuses_open_row_for_same_period(self):
        from rb.saas_billing_services import calculate_invoice_for_restaurant, persist_invoice_from_calculation

        start = timezone.now()
        end = start + timedelta(days=30)
        calc = calculate_invoice_for_restaurant(self.restaurant, start, end, billing_cycle='monthly')
        first = persist_invoice_from_calculation(self.restaurant, self.sub, start, end, calc)
        second = persist_invoice_from_calculation(self.restaurant, self.sub, start, end, calc)
        self.assertEqual(first.id, second.id)
        self.assertEqual(Invoice.objects.filter(restaurant=self.restaurant, period_start=start).count(), 1)


class SaasManualOfflineBillingConfigTests(APITestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.superadmin = UserModel.objects.create_user(
            username='saas-superadmin',
            email='super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        token = RefreshToken.for_user(self.superadmin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_enabling_manual_offline_requires_reason(self):
        response = self.client.put(
            '/api/admin/saas/billing-config/',
            {'manual_offline_billing': True},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_enabling_manual_offline_records_reason(self):
        response = self.client.put(
            '/api/admin/saas/billing-config/',
            {
                'manual_offline_billing': True,
                'manual_offline_billing_reason': 'Pilot partner — offline invoice',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertTrue(data['manual_offline_billing'])
        self.assertEqual(data['manual_offline_billing_reason'], 'Pilot partner — offline invoice')
        self.assertIsNotNone(data['manual_offline_billing_enabled_at'])
        self.assertEqual(data['manual_offline_billing_enabled_by'], self.superadmin.id)


class SaasCustomerOrderLiveOpsTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='saas-cust-owner',
            email='saas-cust@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Cust Rest',
            slug='cust-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='cust-main',
            name='Main',
            city='Pune',
            is_active=True,
            accepts_takeaway=True,
        )
        self.sub = create_trial_subscription(self.restaurant)
        self.sub.status = RestaurantSubscription.Status.PAST_DUE
        self.sub.save()

    def test_past_due_blocks_customer_live_ops_guard(self):
        from rest_framework import serializers

        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

        with self.assertRaises(serializers.ValidationError):
            validate_branch_live_ops_for_customer_order(self.branch)
