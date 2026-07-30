"""Loyalty Phase 2b: campaigns, manual adjustments, birthday bonus, cohort metrics, tier perks."""
import uuid
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.loyalty_campaign_services import calculate_points_with_campaign
from rb.loyalty_config_services import ensure_loyalty_defaults, get_loyalty_program_config, get_loyalty_reporting_metrics
from rb.loyalty_models import (
    LoyaltyAdjustmentLog,
    LoyaltyCampaign,
    LoyaltyProgramConfig,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.loyalty_services import apply_manual_loyalty_adjustment, award_birthday_bonuses
from rb.models import Branch, CustomerAddress, CustomerProfile, Restaurant, User
from rb.order_models import Cart, CartItem, Order
from rb.takeaway_services import log_order_status_change
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class LoyaltyPhase2bTests(APITestCase):
    def setUp(self):
        ensure_loyalty_defaults()
        owner = UserModel.objects.create_user(
            username='p2b_owner',
            email='p2b_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.admin = UserModel.objects.create_user(
            username='p2b_admin',
            email='p2b_admin@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='p2b_customer',
            email='p2b_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Phase2b Customer',
            phone='9876543210',
        )
        self.profile = CustomerProfile.objects.create(user=self.customer)
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='P2B Kitchen',
            slug='p2b-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='p2b-main',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='P2B Burger',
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

    def _cart_with_item(self):
        Cart.objects.filter(user=self.customer).delete()
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)
        return cart

    def _place_delivery_order(self):
        self._cart_with_item()
        payload = {
            'idempotency_key': str(uuid.uuid4()),
            'service_type': 'delivery',
            'payment_method': 'cash',
            'delivery_address_id': self.address.id,
        }
        return self.client.post('/api/orders/place/', payload, format='json')

    def test_manual_credit_adjustment_audit_no_lifetime_change(self):
        self.profile.lifetime_points_earned = 500
        self.profile.save(update_fields=['lifetime_points_earned'])

        log = apply_manual_loyalty_adjustment(
            self.admin,
            self.customer,
            points_delta=100,
            reason='Service recovery',
        )

        self.assertEqual(log.points_delta, 100)
        self.assertEqual(log.reason, 'Service recovery')
        self.assertEqual(LoyaltyAdjustmentLog.objects.count(), 1)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 100)
        self.assertEqual(self.profile.lifetime_points_earned, 500)

        txn = LoyaltyTransaction.objects.get(transaction_type=LoyaltyTransaction.Type.ADMIN_ADJUSTMENT)
        self.assertEqual(txn.points, 100)
        self.assertEqual(txn.points_remaining, 100)

    def test_manual_debit_reduces_balance_only(self):
        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=80,
            points_remaining=80,
        )
        self.profile.loyalty_points = 80
        self.profile.lifetime_points_earned = 300
        self.profile.save(update_fields=['loyalty_points', 'lifetime_points_earned'])

        apply_manual_loyalty_adjustment(
            self.admin,
            self.customer,
            points_delta=-30,
            reason='Correction',
        )

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 50)
        self.assertEqual(self.profile.lifetime_points_earned, 300)

    def test_single_highest_campaign_multiplier_wins(self):
        today = timezone.localdate()
        LoyaltyCampaign.objects.create(
            name='Low boost',
            start_date=today,
            end_date=today,
            bonus_type=LoyaltyCampaign.BonusType.MULTIPLIER,
            bonus_value=Decimal('1.20'),
            eligibility_rule=LoyaltyCampaign.EligibilityRule.NONE,
        )
        LoyaltyCampaign.objects.create(
            name='High boost',
            start_date=today,
            end_date=today,
            bonus_type=LoyaltyCampaign.BonusType.MULTIPLIER,
            bonus_value=Decimal('2.00'),
            eligibility_rule=LoyaltyCampaign.EligibilityRule.NONE,
        )

        points, campaign = calculate_points_with_campaign(
            20,
            Decimal('1.50'),
            user=self.customer,
            order=None,
        )
        self.assertEqual(points, 60)
        self.assertEqual(campaign.name, 'High boost')

    def test_fixed_bonus_campaign_can_win(self):
        today = timezone.localdate()
        LoyaltyCampaign.objects.create(
            name='Signup bonus',
            start_date=today,
            end_date=today,
            bonus_type=LoyaltyCampaign.BonusType.FIXED_BONUS,
            bonus_value=Decimal('100'),
            eligibility_rule=LoyaltyCampaign.EligibilityRule.NONE,
        )

        points, campaign = calculate_points_with_campaign(
            20,
            Decimal('1.00'),
            user=self.customer,
            order=None,
        )
        self.assertEqual(points, 120)
        self.assertEqual(campaign.name, 'Signup bonus')

    def test_first_order_campaign_on_earn(self):
        today = timezone.localdate()
        LoyaltyCampaign.objects.create(
            name='First order 2x',
            start_date=today,
            end_date=today,
            bonus_type=LoyaltyCampaign.BonusType.MULTIPLIER,
            bonus_value=Decimal('2.00'),
            eligibility_rule=LoyaltyCampaign.EligibilityRule.FIRST_COMPLETED_ORDER,
        )

        response = self._place_delivery_order()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 40)
        self.assertIsNotNone(earn.campaign_id)

    def test_campaign_then_cap_applied(self):
        today = timezone.localdate()
        program = get_loyalty_program_config()
        program.max_points_per_order = 25
        program.save(update_fields=['max_points_per_order'])

        LoyaltyCampaign.objects.create(
            name='Double',
            start_date=today,
            end_date=today,
            bonus_type=LoyaltyCampaign.BonusType.MULTIPLIER,
            bonus_value=Decimal('2.00'),
            eligibility_rule=LoyaltyCampaign.EligibilityRule.NONE,
        )

        response = self._place_delivery_order()
        order = Order.objects.get(order_number=response.data['order_number'])
        log_order_status_change(order, order.status, Order.Status.DELIVERED, changed_by=self.customer)

        earn = LoyaltyTransaction.objects.get(order=order, transaction_type=LoyaltyTransaction.Type.EARN)
        self.assertEqual(earn.points, 25)
        self.assertEqual(earn.cap_applied, 'per_order')

    def test_tier_perks_in_admin_settings(self):
        silver = LoyaltyTierConfig.objects.get(tier='silver')
        silver.perks = ['Free delivery on weekends', 'Birthday treat']
        silver.save(update_fields=['perks'])

        response = self.admin_client.get('/api/admin/loyalty/settings/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        silver_data = next(t for t in response.data['tiers'] if t['tier'] == 'silver')
        self.assertEqual(silver_data['perks'], ['Free delivery on weekends', 'Birthday treat'])

    def test_birthday_bonus_awarded_once_per_day(self):
        program = get_loyalty_program_config()
        program.birthday_bonus_points = 50
        program.save(update_fields=['birthday_bonus_points'])

        today = timezone.localdate()
        self.profile.date_of_birth = today.replace(year=1990)
        self.profile.save(update_fields=['date_of_birth'])

        awarded = award_birthday_bonuses()
        self.assertEqual(awarded, 1)
        awarded_again = award_birthday_bonuses()
        self.assertEqual(awarded_again, 0)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.loyalty_points, 50)
        self.assertEqual(self.profile.lifetime_points_earned, 0)

    def test_tier_cohort_metrics(self):
        bronze = LoyaltyTierConfig.objects.get(tier='bronze')
        silver = LoyaltyTierConfig.objects.get(tier='silver')

        c1 = UserModel.objects.create_user(
            username='cohort1',
            email='cohort1@test.com',
            password='pass',
            role='customer',
        )
        c2 = UserModel.objects.create_user(
            username='cohort2',
            email='cohort2@test.com',
            password='pass',
            role='customer',
        )
        CustomerProfile.objects.create(
            user=c1,
            lifetime_points_earned=bronze.lifetime_points_threshold,
            loyalty_points=100,
        )
        CustomerProfile.objects.create(
            user=c2,
            lifetime_points_earned=silver.lifetime_points_threshold,
            loyalty_points=200,
        )
        LoyaltyTransaction.objects.create(
            user=c1,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=100,
            points_remaining=100,
        )
        LoyaltyTransaction.objects.create(
            user=c2,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=200,
            points_remaining=200,
        )

        metrics = get_loyalty_reporting_metrics()
        self.assertIn('tier_cohorts', metrics)
        bronze_cohort = next(c for c in metrics['tier_cohorts'] if c['tier'] == 'bronze')
        self.assertGreaterEqual(bronze_cohort['active_members'], 1)

    def test_admin_adjustment_api_requires_reason(self):
        response = self.admin_client.post(
            '/api/admin/loyalty/adjustments/',
            {'customer_id': self.customer.id, 'points_delta': 10, 'reason': ''},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_customer_lookup(self):
        response = self.admin_client.get('/api/admin/loyalty/customers/', {'q': 'p2b_customer'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(any(r['id'] == self.customer.id for r in response.data['results']))

    def test_profile_date_of_birth_update(self):
        response = self.client.patch(
            '/api/profile/',
            {'date_of_birth': '1992-05-15'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['date_of_birth'], '1992-05-15')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.date_of_birth, date(1992, 5, 15))

    def test_admin_user_detail_includes_loyalty_for_customer(self):
        self.profile.lifetime_points_earned = 1200
        self.profile.save(update_fields=['lifetime_points_earned'])
        LoyaltyTransaction.objects.create(
            user=self.customer,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=50,
            points_remaining=50,
        )

        response = self.admin_client.get(f'/api/admin/users/{self.customer.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('loyalty', response.data)
        self.assertEqual(response.data['loyalty']['points_balance'], 50)
        self.assertEqual(response.data['loyalty']['lifetime_points_earned'], 1200)
