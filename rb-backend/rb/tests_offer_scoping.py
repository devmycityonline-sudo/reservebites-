import uuid
import datetime
import zoneinfo
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import issue_kiosk_token
from rb.models import Branch, Restaurant, Table, User
from rb.offer_code_utils import generate_unique_offer_code
from rb.offer_models import Offer, OfferRedemption
from rb.offer_services import (
    PHONE_REQUIRED_FOR_OFFER_MESSAGE,
    offer_applies_to_branch,
    validate_offer_for_checkout,
)
from rb.tests_offer_pricing import OfferPricingMixin
from rb.tests_pos_kiosk_offers import PosKioskOfferMixin


class OfferServiceTypeScopingTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.delivery_offer = self._create_offer(
            code='DELONLY',
            service_types=['delivery'],
        )

    def test_validate_rejects_mismatched_service_type(self):
        result = validate_offer_for_checkout(
            self.delivery_offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type='dine_in',
        )
        self.assertFalse(result['valid'])
        self.assertIn('not valid for your order type', result['errors'][0].lower())

    def test_validate_rejects_when_service_type_omitted_on_scoped_offer(self):
        result = validate_offer_for_checkout(
            self.delivery_offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            service_type=None,
        )
        self.assertFalse(result['valid'])
        self.assertIn('not valid for your order type', result['errors'][0].lower())

    def test_validate_api_rejects_mismatched_service_type(self):
        response = self.client.get(
            f'/api/offers/{self.delivery_offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '500',
                'serviceType': 'takeaway',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['valid'])
        self.assertIn('not valid for your order type', response.data['errors'][0].lower())

    def test_validate_api_rejects_omitted_service_type_on_scoped_offer(self):
        response = self.client.get(
            f'/api/offers/{self.delivery_offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '500',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['valid'])
        self.assertIn('not valid for your order type', response.data['errors'][0].lower())


class OfferBranchScopingTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.branch_b = Branch.objects.create(
            restaurant=self.restaurant,
            name='Second Branch',
            branch_code='offer-pricing-second',
            city='Mumbai',
            is_active=True,
        )
        self.branch_a_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Branch A only',
            code='BRANCHA',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=30),
            is_active=True,
            show_on_page=True,
            branch_ids=[self.branch.id],
        )
        self.branch_b_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Branch B only',
            code='BRANCHB',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('15'),
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=30),
            is_active=True,
            show_on_page=True,
            branch_ids=[self.branch_b.id],
        )
        self.all_branches_offer = self._create_offer(
            code='ALLBR',
            branch_ids=[],
            show_on_page=True,
        )

    def test_offer_applies_to_branch_empty_means_all_branches(self):
        self.assertTrue(offer_applies_to_branch(self.all_branches_offer, self.branch.id))
        self.assertTrue(offer_applies_to_branch(self.all_branches_offer, self.branch_b.id))

    def test_validate_accepts_matching_branch(self):
        result = validate_offer_for_checkout(
            self.branch_a_offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            branch_id=self.branch.id,
        )
        self.assertTrue(result['valid'])

    def test_validate_rejects_mismatched_branch(self):
        result = validate_offer_for_checkout(
            self.branch_a_offer,
            user=self.customer,
            subtotal=Decimal('500'),
            cart_menu_item_ids=[self.burger.id],
            branch_id=self.branch_b.id,
        )
        self.assertFalse(result['valid'])
        self.assertEqual(result['reason'], 'invalid_branch')
        self.assertIn('not valid for the selected branch', result['message'].lower())

    def test_validate_api_rejects_mismatched_branch(self):
        response = self.client.get(
            f'/api/offers/{self.branch_a_offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '500',
                'branchId': self.branch_b.id,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['valid'])
        self.assertEqual(response.data['reason'], 'invalid_branch')

    def test_owner_list_filtered_by_active_branch(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(
            '/api/offers/',
            {'restaurantId': self.restaurant.id, 'branchId': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data}
        self.assertIn(self.branch_a_offer.code, codes)
        self.assertIn(self.all_branches_offer.code, codes)
        self.assertNotIn(self.branch_b_offer.code, codes)

    def test_public_list_filtered_by_branch(self):
        response = self.client.get(
            '/api/offers/',
            {
                'restaurantId': self.restaurant.id,
                'public': 'true',
                'branchId': self.branch_b.id,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data}
        self.assertIn(self.branch_b_offer.code, codes)
        self.assertIn(self.all_branches_offer.code, codes)
        self.assertNotIn(self.branch_a_offer.code, codes)

    def test_marketplace_includes_non_primary_branch_scoped_offer(self):
        response = self.client.get(
            '/api/offers/',
            {
                'public': 'true',
                'serviceType': 'delivery',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data}
        self.assertIn(self.branch_b_offer.code, codes)
        branch_b_row = next(row for row in response.data if row['code'] == self.branch_b_offer.code)
        self.assertEqual(branch_b_row['branchId'], self.branch_b.id)

    def test_marketplace_includes_offer_for_city_in_user_area(self):
        response = self.client.get(
            '/api/offers/',
            {
                'public': 'true',
                'serviceType': 'delivery',
                'city': 'Mumbai',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data}
        self.assertIn(self.all_branches_offer.code, codes)

    def test_per_branch_disable_hides_offer_from_public_list_only_for_that_branch(self):
        self.all_branches_offer.disabled_branch_ids = [self.branch_b.id]
        self.all_branches_offer.save(update_fields=['disabled_branch_ids'])

        public_a = self.client.get(
            '/api/offers/',
            {
                'restaurantId': self.restaurant.id,
                'public': 'true',
                'branchId': self.branch.id,
            },
        )
        public_b = self.client.get(
            '/api/offers/',
            {
                'restaurantId': self.restaurant.id,
                'public': 'true',
                'branchId': self.branch_b.id,
            },
        )
        self.assertEqual(public_a.status_code, status.HTTP_200_OK)
        self.assertEqual(public_b.status_code, status.HTTP_200_OK)
        self.assertIn(self.all_branches_offer.code, {row['code'] for row in public_a.data})
        self.assertNotIn(self.all_branches_offer.code, {row['code'] for row in public_b.data})

    def test_owner_toggle_with_branch_id_disables_only_selected_branch(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/offers/{self.all_branches_offer.id}/toggle/',
            {'branchId': self.branch_b.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['isActiveForBranch'])
        self.assertEqual(response.data['status'], 'inactive')

        self.all_branches_offer.refresh_from_db()
        self.assertTrue(self.all_branches_offer.is_active)
        self.assertIn(self.branch_b.id, self.all_branches_offer.disabled_branch_ids)

        owner_a = self.client.get(
            '/api/offers/',
            {'restaurantId': self.restaurant.id, 'branchId': self.branch.id},
        )
        owner_b = self.client.get(
            '/api/offers/',
            {'restaurantId': self.restaurant.id, 'branchId': self.branch_b.id},
        )
        row_a = next(row for row in owner_a.data if row['code'] == self.all_branches_offer.code)
        row_b = next(row for row in owner_b.data if row['code'] == self.all_branches_offer.code)
        self.assertEqual(row_a['status'], 'active')
        self.assertEqual(row_b['status'], 'inactive')

    def test_owner_branch_toggle_reenables_globally_inactive_offer_for_branch(self):
        self.all_branches_offer.is_active = False
        self.all_branches_offer.disabled_branch_ids = [self.branch_b.id]
        self.all_branches_offer.save(update_fields=['is_active', 'disabled_branch_ids'])

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/offers/{self.all_branches_offer.id}/toggle/',
            {'branchId': self.branch_b.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['isActiveForBranch'])
        self.assertEqual(response.data['status'], 'active')

        self.all_branches_offer.refresh_from_db()
        self.assertTrue(self.all_branches_offer.is_active)
        self.assertNotIn(self.branch_b.id, self.all_branches_offer.disabled_branch_ids)


class PublicRestaurantCardOfferBadgeTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.restaurant.service_types = ['delivery']
        self.restaurant.save(update_fields=['service_types'])
        self.branch_b = Branch.objects.create(
            restaurant=self.restaurant,
            name='Second Branch',
            branch_code='offer-badge-second',
            city='Mumbai',
            is_active=True,
        )
        self.bogo_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Buy 2 Get 1',
            code='B2G1BADGE',
            type=Offer.OfferType.BOGO,
            buy_quantity=2,
            get_quantity=1,
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=30),
            is_active=True,
            show_on_page=True,
            branch_ids=[],
        )

    def _card_by_branch(self, branch_id):
        response = self.client.get('/api/public/home/nearby-restaurants/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return next(
            (row for row in response.data['results'] if row['branch_id'] == branch_id),
            None,
        )

    def test_nearby_card_shows_offer_badge_when_enabled_for_branch(self):
        card = self._card_by_branch(self.branch.id)
        self.assertIsNotNone(card)
        self.assertEqual(card['offer_badge'], 'Buy 2 Get 1')

    def test_per_branch_disable_removes_offer_badge_from_that_branch_card(self):
        self.bogo_offer.disabled_branch_ids = [self.branch_b.id]
        self.bogo_offer.save(update_fields=['disabled_branch_ids'])

        card_main = self._card_by_branch(self.branch.id)
        card_second = self._card_by_branch(self.branch_b.id)
        self.assertEqual(card_main['offer_badge'], 'Buy 2 Get 1')
        self.assertIsNone(card_second['offer_badge'])

    def test_globally_inactive_offer_never_produces_badge(self):
        self.bogo_offer.is_active = False
        self.bogo_offer.save(update_fields=['is_active'])

        card_main = self._card_by_branch(self.branch.id)
        card_second = self._card_by_branch(self.branch_b.id)
        self.assertIsNone(card_main['offer_badge'])
        self.assertIsNone(card_second['offer_badge'])


class PublicOfferScheduleListingTests(OfferPricingMixin, APITestCase):
    IST = zoneinfo.ZoneInfo('Asia/Kolkata')

    def setUp(self):
        self.setUpOfferFixtures()
        window_start = self.now - timedelta(days=30)
        window_end = self.now + timedelta(days=30)
        self.wednesday_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Wednesday deal',
            code='WEDONLY',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=window_start,
            end_date=window_end,
            is_active=True,
            show_on_page=True,
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': ['wednesday'],
                'all_day': True,
                'time_windows': [],
            },
        )
        self.timed_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Evening deal',
            code='EVENING',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('15'),
            start_date=window_start,
            end_date=window_end,
            is_active=True,
            show_on_page=True,
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': [],
                'all_day': False,
                'time_windows': [{'start': '18:00', 'end': '21:00'}],
            },
        )
        self.plain_offer = self._create_offer(
            code='PLAIN10',
            show_on_page=True,
            schedule={},
            start_date=window_start,
            end_date=window_end,
        )

    def _public_codes(self, frozen_now: datetime.datetime) -> set[str]:
        with patch('rb.offer_views.timezone.now', return_value=frozen_now):
            response = self.client.get(
                '/api/offers/',
                {
                    'restaurantId': self.restaurant.id,
                    'public': 'true',
                },
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return {row['code'] for row in response.data}

    def test_wednesday_only_offer_excluded_on_tuesday(self):
        tuesday = datetime.datetime(2026, 7, 7, 12, 0, tzinfo=self.IST)
        codes = self._public_codes(tuesday)
        self.assertNotIn(self.wednesday_offer.code, codes)
        self.assertIn(self.plain_offer.code, codes)

    def test_wednesday_only_offer_included_on_wednesday(self):
        wednesday = datetime.datetime(2026, 7, 8, 12, 0, tzinfo=self.IST)
        codes = self._public_codes(wednesday)
        self.assertIn(self.wednesday_offer.code, codes)

    def test_time_window_offer_excluded_outside_hours(self):
        outside = datetime.datetime(2026, 7, 8, 17, 59, tzinfo=self.IST)
        codes = self._public_codes(outside)
        self.assertNotIn(self.timed_offer.code, codes)

    def test_time_window_offer_included_inside_hours(self):
        inside = datetime.datetime(2026, 7, 8, 18, 0, tzinfo=self.IST)
        codes = self._public_codes(inside)
        self.assertIn(self.timed_offer.code, codes)

    def test_checkout_still_rejects_wednesday_offer_on_tuesday(self):
        tuesday = datetime.datetime(2026, 7, 7, 12, 0, tzinfo=self.IST)
        with patch('rb.offer_services.timezone.now', return_value=tuesday):
            result = validate_offer_for_checkout(
                self.wednesday_offer,
                user=self.customer,
                subtotal=Decimal('500'),
                cart_menu_item_ids=[self.burger.id],
            )
        self.assertFalse(result['valid'])

    def test_marketplace_public_list_excludes_out_of_schedule_offer(self):
        tuesday = datetime.datetime(2026, 7, 7, 12, 0, tzinfo=self.IST)
        with patch('rb.offer_views.timezone.now', return_value=tuesday):
            response = self.client.get(
                '/api/offers/',
                {
                    'public': 'true',
                    'serviceType': 'delivery',
                },
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {row['code'] for row in response.data}
        self.assertNotIn(self.wednesday_offer.code, codes)


class OfferCodeUniquenessTests(OfferPricingMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        self.other_owner = User.objects.create_user(
            username='offer-code-other-owner',
            email='offer-code-other-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_restaurant = Restaurant.objects.create(
            name='Other Kitchen',
            slug='other-kitchen',
            owner=self.other_owner,
            city='Mumbai',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.existing_offer = self._create_offer(code='SHARED10', show_on_page=True)

    def test_duplicate_code_same_restaurant_rejected(self):
        self.client.force_authenticate(user=self.owner)
        payload = {
            'restaurantId': self.restaurant.id,
            'title': 'Duplicate local',
            'code': self.existing_offer.code,
            'type': Offer.OfferType.FLAT,
            'discountType': Offer.DiscountType.PERCENTAGE,
            'discountValue': '10',
            'startDate': (self.now - timedelta(days=1)).isoformat(),
            'endDate': (self.now + timedelta(days=30)).isoformat(),
            'isActive': True,
            'showOnPage': True,
        }
        response = self.client.post('/api/offers/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already exists', str(response.data).lower())

    def test_duplicate_code_different_restaurant_rejected(self):
        self.client.force_authenticate(user=self.other_owner)
        payload = {
            'restaurantId': self.other_restaurant.id,
            'title': 'Duplicate cross-restaurant',
            'code': self.existing_offer.code,
            'type': Offer.OfferType.FLAT,
            'discountType': Offer.DiscountType.PERCENTAGE,
            'discountValue': '15',
            'startDate': (self.now - timedelta(days=1)).isoformat(),
            'endDate': (self.now + timedelta(days=30)).isoformat(),
            'isActive': True,
            'showOnPage': True,
        }
        response = self.client.post('/api/offers/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already exists', str(response.data).lower())

    @patch('rb.offer_code_utils.offer_code_taken')
    def test_generate_unique_offer_code_retries_on_collision(self, mock_taken):
        mock_taken.side_effect = [True, True, False]
        code = generate_unique_offer_code()
        self.assertTrue(code.startswith('OFFER'))
        self.assertEqual(mock_taken.call_count, 3)

    def test_checkout_lookup_is_restaurant_scoped(self):
        response = self.client.get(
            f'/api/offers/{self.existing_offer.code}/validate/',
            {
                'restaurantId': self.other_restaurant.id,
                'orderAmount': '500',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(response.data['valid'])

        ok = self.client.get(
            f'/api/offers/{self.existing_offer.code}/validate/',
            {
                'restaurantId': self.restaurant.id,
                'orderAmount': '500',
            },
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertTrue(ok.data['valid'])

    def test_generate_code_endpoint_returns_unique_code(self):
        self.client.force_authenticate(user=self.owner)
        first = self.client.get('/api/offers/generate-code/')
        second = self.client.get('/api/offers/generate-code/')
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertNotEqual(first.data['code'], second.data['code'])
        self.assertTrue(first.data['code'].startswith('OFFER'))


class PosPhoneOfferLimitTests(PosKioskOfferMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        now = timezone.now()
        self.limited_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Once Per Phone',
            code='PHONE1',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=now,
            end_date=now + timedelta(days=365),
            is_active=True,
            max_uses_per_user=1,
        )
        self.phone_a = '9876543210'
        self.phone_b = '9123456789'

    def _pos_order_payload(self, *, phone: str, idempotency_key: str | None = None):
        return {
            'branch_id': self.branch.id,
            'service_type': 'dine_in',
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 2}],
            'table_id': self.table.id,
            'idempotency_key': idempotency_key or str(uuid.uuid4()),
            'offer_code': self.limited_offer.code,
            'customer_phone': phone,
        }

    def test_pos_per_phone_limit_blocks_repeat_same_phone(self):
        first = self.client.post('/api/orders/pos/', self._pos_order_payload(phone=self.phone_a), format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)

        second = self.client.post(
            '/api/orders/pos/',
            self._pos_order_payload(phone=self.phone_a),
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST, second.data)
        self.assertIn('already used', str(second.data).lower())

    def test_pos_per_phone_limit_allows_different_phone(self):
        first = self.client.post('/api/orders/pos/', self._pos_order_payload(phone=self.phone_a), format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)

        second = self.client.post(
            '/api/orders/pos/',
            self._pos_order_payload(phone=self.phone_b),
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED, second.data)
        self.assertEqual(
            OfferRedemption.objects.filter(offer=self.limited_offer).count(),
            2,
        )

    def test_pos_requires_phone_for_per_user_limited_offer(self):
        response = self.client.post(
            '/api/orders/pos/',
            {
                'branch_id': self.branch.id,
                'service_type': 'dine_in',
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 2}],
                'table_id': self.table.id,
                'idempotency_key': str(uuid.uuid4()),
                'offer_code': self.limited_offer.code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertIn(PHONE_REQUIRED_FOR_OFFER_MESSAGE.lower(), str(response.data).lower())


class KioskPhoneOfferLimitTests(PosKioskOfferMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()
        now = timezone.now()
        self.limited_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Kiosk Once Per Phone',
            code='KPHONE1',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=now,
            end_date=now + timedelta(days=365),
            is_active=True,
            max_uses_per_user=1,
        )
        self.kiosk_client = self.client.__class__()
        self.kiosk_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.kiosk_token}')
        self.phone_a = '9876543210'
        self.phone_b = '9123456789'

    def _kiosk_order_payload(self, *, phone: str):
        return {
            'service_type': 'takeaway',
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 2}],
            'idempotency_key': str(uuid.uuid4()),
            'offer_code': self.limited_offer.code,
            'customer_phone': phone,
            'payment_method': 'cash',
        }

    def test_kiosk_different_phones_both_succeed_despite_shared_guest_user(self):
        first = self.kiosk_client.post(
            '/api/kiosk/orders/',
            self._kiosk_order_payload(phone=self.phone_a),
            format='json',
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)

        second = self.kiosk_client.post(
            '/api/kiosk/orders/',
            self._kiosk_order_payload(phone=self.phone_b),
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_201_CREATED, second.data)

        redemptions = OfferRedemption.objects.filter(offer=self.limited_offer)
        self.assertEqual(redemptions.count(), 2)
        phones = {r.redeemed_by_phone for r in redemptions}
        self.assertEqual(phones, {self.phone_a, self.phone_b})

    def test_kiosk_repeat_same_phone_rejected(self):
        first = self.kiosk_client.post(
            '/api/kiosk/orders/',
            self._kiosk_order_payload(phone=self.phone_a),
            format='json',
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)

        second = self.kiosk_client.post(
            '/api/kiosk/orders/',
            self._kiosk_order_payload(phone=self.phone_a),
            format='json',
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST, second.data)
        self.assertIn('already used', str(second.data).lower())
