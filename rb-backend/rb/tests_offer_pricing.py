import datetime
import uuid
import zoneinfo
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuComboComponent, MenuItem
from rb.models import Branch, CustomerAddress, Restaurant, User
from rb.offer_models import Offer, OfferRedemption
from rb.offer_schedule_utils import offer_is_active_now
from rb.offer_services import (
    OFFER_LIMIT_RACE_TOTAL_MESSAGE,
    OFFER_LIMIT_RACE_USER_MESSAGE,
    OFFER_NOT_AVAILABLE_MESSAGE,
    OFFER_STACKING_MESSAGE,
    OfferLimitExceededError,
    compute_offer_discount,
    record_offer_redemption,
    reject_offer_stacking,
    validate_offer_for_checkout,
)
from rb.reservation_utils import WEEKDAY_KEYS
from rb.order_models import Cart, CartItem, Order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()
IST = zoneinfo.ZoneInfo('Asia/Kolkata')


class OfferPricingMixin:
    def setUpOfferFixtures(self):
        self.owner = UserModel.objects.create_user(
            username='offer-pricing-owner',
            email='offer-pricing-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Offer Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='offer-pricing-customer',
            email='offer-pricing-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Offer Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Offer Pricing Kitchen',
            slug='offer-pricing-kitchen',
            owner=self.owner,
            city='Mumbai',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='offer-pricing-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.burger = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Burger',
            base_price=Decimal('100.00'),
            discount_percent=Decimal('10'),
            is_active=True,
            is_available=True,
        )
        self.fries = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Fries',
            base_price=Decimal('60.00'),
            is_active=True,
            is_available=True,
        )
        self.combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Combo Meal',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('180.00'),
            is_active=True,
            is_available=True,
        )
        MenuComboComponent.objects.create(
            combo_item=self.combo,
            component_item=self.burger,
            quantity=1,
            sort_order=0,
        )
        MenuComboComponent.objects.create(
            combo_item=self.combo,
            component_item=self.fries,
            quantity=1,
            sort_order=1,
        )
        self.now = timezone.now()

    def _create_offer(self, **kwargs):
        defaults = {
            'restaurant': self.restaurant,
            'title': 'Test Offer',
            'code': 'TESTOFFER',
            'type': Offer.OfferType.FLAT,
            'discount_type': Offer.DiscountType.PERCENTAGE,
            'discount_value': Decimal('10'),
            'start_date': self.now - datetime.timedelta(days=1),
            'end_date': self.now + datetime.timedelta(days=30),
            'is_active': True,
            'schedule': {},
        }
        defaults.update(kwargs)
        return Offer.objects.create(**defaults)

    def _line(self, menu_item, quantity):
        return {'menu_item': menu_item, 'quantity': quantity}

    def _create_order(self, *, user=None, order_number=None):
        user = user or self.customer
        return Order.objects.create(
            order_number=order_number or f'RB-TEST-{uuid.uuid4().hex[:8].upper()}',
            user=user,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('0'),
            total_amount=Decimal('100.00'),
        )


class ScheduleEnforcementTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_rejects_offer_outside_date_range_schedule(self):
        offer = self._create_offer(
            code='DATERANGE',
            schedule={
                'mode': 'date_range',
                'timezone': 'Asia/Kolkata',
                'date_range': {
                    'start': (self.now - datetime.timedelta(days=10)).isoformat(),
                    'end': (self.now - datetime.timedelta(days=1)).isoformat(),
                },
                'all_day': True,
            },
        )
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
        )
        self.assertFalse(result['valid'])
        self.assertEqual(result['reason'], 'expired')
        self.assertEqual(result['message'], 'This offer has expired.')

    def test_rejects_offer_on_wrong_weekday(self):
        today_key = WEEKDAY_KEYS[timezone.now().astimezone(IST).weekday()]
        allowed_day = next(day for day in WEEKDAY_KEYS if day != today_key)
        offer = self._create_offer(
            code='WEEKDAY',
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': [allowed_day],
                'all_day': True,
            },
        )
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
        )
        self.assertFalse(result['valid'])
        self.assertEqual(result['reason'], 'weekday_restricted')
        self.assertIn('only available on', result['message'])
        self.assertIn(allowed_day[:3].title(), result['allowed_days'][0])

    def test_legacy_date_range_fallback_still_validates(self):
        offer = self._create_offer(
            code='LEGACY',
            schedule={},
            start_date=self.now - datetime.timedelta(days=1),
            end_date=self.now + datetime.timedelta(days=1),
        )
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
        )
        self.assertTrue(result['valid'])


class BogoDiscountTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def _bogo_offer(self, rules=None):
        return self._create_offer(
            code='BOGO',
            type=Offer.OfferType.BOGO,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('0'),
            applicable_to=[self.burger.id],
            buy_quantity=2,
            get_quantity=1,
            rules=rules or {
                'buy_item_ids': [self.burger.id],
                'get_item_ids': [self.burger.id],
                'buy_quantity': 2,
                'get_quantity': 1,
                'get_discount_percent': 100,
            },
        )

    def test_buy_two_get_one_free_uses_base_price(self):
        offer = self._bogo_offer()
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('300'),
            line_items=[self._line(self.burger, 3)],
        )
        self.assertEqual(discount, Decimal('100.00'))

    def test_buy_four_get_two_free_across_two_sets(self):
        """Four buy-units with buy-2-get-1 rules → two complete sets → two free units."""
        offer = self._bogo_offer()
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('400'),
            line_items=[self._line(self.burger, 4)],
        )
        self.assertEqual(discount, Decimal('200.00'))

    def test_insufficient_buy_quantity_yields_no_discount(self):
        offer = self._bogo_offer()
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('100'),
            line_items=[self._line(self.burger, 1)],
        )
        self.assertEqual(discount, Decimal('0'))
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('100'),
            line_items=[self._line(self.burger, 1)],
            service_type='delivery',
        )
        self.assertFalse(result['valid'])

    def test_legacy_menu_item_ids_count_repeated_ids_as_quantity(self):
        """Validate callers must repeat menu item ids once per unit (qty 2 → id,id)."""
        offer = self._bogo_offer()
        under = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('200'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
        )
        self.assertFalse(under['valid'])
        self.assertTrue(any('more' in err.lower() for err in under['errors']))

        ok = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('200'),
            cart_menu_item_ids=[self.burger.id, self.burger.id],
            service_type='delivery',
        )
        self.assertTrue(ok['valid'])
        self.assertEqual(str(ok['discount_amount']), '100.00')

    def test_get_item_not_in_cart_yields_no_discount(self):
        offer = self._bogo_offer(
            rules={
                'buy_item_ids': [self.burger.id],
                'get_item_ids': [self.fries.id],
                'buy_quantity': 2,
                'get_quantity': 1,
                'get_discount_percent': 100,
            },
        )
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('200'),
            line_items=[self._line(self.burger, 2)],
        )
        self.assertEqual(discount, Decimal('0'))


class BogoComboExclusionTests(OfferPricingMixin, TestCase):
    """Combo cart lines must not satisfy standalone ITEM/BOGO item-id matching."""

    def setUp(self):
        self.setUpOfferFixtures()

    def _burger_bogo_offer(self):
        return self._create_offer(
            code='BOGOBURGER',
            type=Offer.OfferType.BOGO,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('0'),
            applicable_to=[self.burger.id],
            buy_quantity=2,
            get_quantity=1,
            rules={
                'buy_item_ids': [self.burger.id],
                'get_item_ids': [self.burger.id],
                'buy_quantity': 2,
                'get_quantity': 1,
                'get_discount_percent': 100,
            },
        )

    def test_combo_with_target_component_does_not_qualify_for_bogo(self):
        offer = self._burger_bogo_offer()
        line_items = [self._line(self.combo, 1)]

        self.assertEqual(
            compute_offer_discount(offer, subtotal=Decimal('180.00'), line_items=line_items),
            Decimal('0'),
        )
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('180.00'),
            line_items=line_items,
            service_type='delivery',
        )
        self.assertFalse(result['valid'])

    def test_standalone_target_item_qualifies_for_bogo(self):
        offer = self._burger_bogo_offer()
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('200.00'),
            line_items=[self._line(self.burger, 2)],
        )
        self.assertEqual(discount, Decimal('100.00'))

    def test_combo_plus_standalone_counts_only_standalone_units(self):
        offer = self._burger_bogo_offer()
        line_items = [self._line(self.combo, 1), self._line(self.burger, 2)]
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('380.00'),
            line_items=line_items,
        )
        self.assertEqual(discount, Decimal('100.00'))

    def test_item_offer_ineligible_when_only_combo_contains_target_component(self):
        offer = self._create_offer(
            code='ITEMBURGER',
            type=Offer.OfferType.ITEM,
            discount_value=Decimal('10'),
            applicable_to=[self.burger.id],
        )
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('180.00'),
            line_items=[self._line(self.combo, 1)],
        )
        self.assertEqual(discount, Decimal('0'))


class ComboOfferTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_combo_offer_applies_to_subtotal_when_combo_in_cart(self):
        offer = self._create_offer(
            code='COMBO10',
            type=Offer.OfferType.COMBO,
            discount_value=Decimal('10'),
            applicable_to=[self.combo.id],
        )
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('180'),
            line_items=[self._line(self.combo, 1)],
        )
        self.assertEqual(discount, Decimal('18.00'))

    def test_combo_offer_rejected_without_qualifying_combo(self):
        offer = self._create_offer(
            code='COMBO10',
            type=Offer.OfferType.COMBO,
            discount_value=Decimal('10'),
            applicable_to=[self.combo.id],
        )
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('100'),
            line_items=[self._line(self.burger, 1)],
            service_type='delivery',
        )
        self.assertFalse(result['valid'])


class FlatOfferRegressionTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_flat_percentage_still_discounts_subtotal(self):
        offer = self._create_offer(
            code='FLAT20',
            type=Offer.OfferType.FLAT,
            discount_value=Decimal('20'),
        )
        discount = compute_offer_discount(
            offer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
        )
        self.assertEqual(discount, Decimal('100.00'))


class OfferStackingTests(SimpleTestCase):
    def test_reject_second_distinct_offer(self):
        error = reject_offer_stacking(
            existing_offer_code='SAVE10',
            new_offer_code='SAVE20',
        )
        self.assertEqual(error, OFFER_STACKING_MESSAGE)

    def test_same_offer_code_allowed(self):
        self.assertIsNone(
            reject_offer_stacking(existing_offer_code='SAVE10', new_offer_code='save10')
        )


class OfferStackingCheckoutTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_validate_rejects_second_offer(self):
        offer = self._create_offer(code='SECOND')
        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
            existing_offer_code='FIRST',
            offer_code='SECOND',
        )
        self.assertFalse(result['valid'])
        self.assertIn(OFFER_STACKING_MESSAGE, result['errors'])


class DeliveryOrderOfferPersistenceTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.offer = self._create_offer(
            code='DELIVERY10',
            type=Offer.OfferType.FLAT,
            discount_value=Decimal('10'),
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Test',
            city='Mumbai',
            state='Maharashtra',
            pincode='400001',
            is_default=True,
        )
        self.burger.discount_percent = Decimal('0')
        self.burger.save(update_fields=['discount_percent'])
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.burger, quantity=2)

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_delivery_order_persists_offer_fields(self):
        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
                'offer_code': self.offer.code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        order = Order.objects.get(user=self.customer)
        self.assertEqual(order.offer_id, self.offer.id)
        self.assertEqual(order.offer_code, self.offer.code)
        self.assertEqual(order.discount_amount, Decimal('20.00'))


class OfferRedemptionLimitTests(OfferPricingMixin, TestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.other_customer = UserModel.objects.create_user(
            username='offer-pricing-customer-2',
            email='offer-pricing-customer-2@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Offer Customer Two',
        )

    def test_successful_single_redemption_increments_count(self):
        offer = self._create_offer(code='SINGLE', max_total_uses=5)
        order = self._create_order()
        record_offer_redemption(offer, self.customer, order)
        offer.refresh_from_db()
        self.assertEqual(offer.total_used_count, 1)
        self.assertEqual(OfferRedemption.objects.filter(offer=offer).count(), 1)

    def test_max_total_uses_second_redemption_raises_under_lock(self):
        offer = self._create_offer(code='TOTALCAP', max_total_uses=1)
        first_order = self._create_order(user=self.customer)
        record_offer_redemption(offer, self.customer, first_order)

        second_order = self._create_order(user=self.other_customer)
        with self.assertRaises(OfferLimitExceededError) as ctx:
            record_offer_redemption(offer, self.other_customer, second_order)
        self.assertEqual(ctx.exception.message, OFFER_LIMIT_RACE_TOTAL_MESSAGE)
        self.assertEqual(OfferRedemption.objects.filter(offer=offer).count(), 1)

    def test_max_uses_per_user_second_redemption_raises_under_lock(self):
        offer = self._create_offer(code='USERCAP', max_uses_per_user=1)
        first_order = self._create_order()
        record_offer_redemption(offer, self.customer, first_order)

        second_order = self._create_order()
        with self.assertRaises(OfferLimitExceededError) as ctx:
            record_offer_redemption(offer, self.customer, second_order)
        self.assertEqual(ctx.exception.message, OFFER_LIMIT_RACE_USER_MESSAGE)
        self.assertEqual(
            OfferRedemption.objects.filter(offer=offer, user=self.customer).count(),
            1,
        )

    def test_validate_pre_check_can_pass_before_authoritative_cap_fails(self):
        offer = self._create_offer(code='TOCTOU', max_total_uses=1)
        first_order = self._create_order(user=self.other_customer)
        record_offer_redemption(offer, self.other_customer, first_order)

        result = validate_offer_for_checkout(
            offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='delivery',
        )
        self.assertTrue(result['valid'])

        race_order = self._create_order(user=self.customer)
        with self.assertRaises(OfferLimitExceededError):
            record_offer_redemption(offer, self.customer, race_order)

    def test_order_creation_rolls_back_when_redemption_cap_fails(self):
        offer = self._create_offer(code='ROLLBACK', max_total_uses=1)
        existing_order = self._create_order(user=self.other_customer)
        record_offer_redemption(offer, self.other_customer, existing_order)

        initial_order_count = Order.objects.count()
        with self.assertRaises(OfferLimitExceededError):
            with transaction.atomic():
                pending_order = self._create_order(user=self.customer)
                record_offer_redemption(offer, self.customer, pending_order)

        self.assertEqual(Order.objects.count(), initial_order_count)
        self.assertFalse(Order.objects.filter(user=self.customer).exists())


class OfferValidateStackingApiTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.offer = self._create_offer(code='STACKTEST')

    def test_validate_endpoint_rejects_stacked_offer(self):
        response = self.client.get(
            f'/api/offers/{self.offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '500',
                'menuItemIds': str(self.burger.id),
                'serviceType': 'delivery',
                'currentOfferCode': 'ALREADY',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['valid'])
        self.assertIn(OFFER_STACKING_MESSAGE, response.data['errors'])


class OfferValidateBogoQuantityApiTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.offer = self._create_offer(
            code='BOGOQTY',
            type=Offer.OfferType.BOGO,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('0'),
            applicable_to=[self.burger.id],
            buy_quantity=2,
            get_quantity=1,
            rules={
                'buy_item_ids': [self.burger.id],
                'get_item_ids': [self.burger.id],
                'buy_quantity': 2,
                'get_quantity': 1,
                'get_discount_percent': 100,
            },
        )

    def test_validate_api_counts_repeated_menu_item_ids_as_units(self):
        under = self.client.get(
            f'/api/offers/{self.offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '200',
                'menuItemIds': str(self.burger.id),
                'serviceType': 'delivery',
            },
        )
        self.assertEqual(under.status_code, status.HTTP_200_OK)
        self.assertFalse(under.data['valid'])

        ok = self.client.get(
            f'/api/offers/{self.offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '200',
                'menuItemIds': f'{self.burger.id},{self.burger.id}',
                'serviceType': 'delivery',
            },
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertTrue(ok.data['valid'])
        self.assertEqual(str(ok.data['discount_amount']), '100.00')
