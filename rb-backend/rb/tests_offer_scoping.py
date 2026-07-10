import uuid
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import issue_kiosk_token
from rb.models import Table
from rb.offer_models import Offer, OfferRedemption
from rb.offer_services import (
    PHONE_REQUIRED_FOR_OFFER_MESSAGE,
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
