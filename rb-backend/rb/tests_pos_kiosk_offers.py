import uuid
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import issue_kiosk_token
from rb.models import Branch, Kiosk, Restaurant
from rb.offer_models import Offer
from rb.order_models import Order
from rb.pos_discount_services import apply_pos_bill_discount
from rb.pos_services import build_pos_line_items, create_pos_order
from rb.bill_services import generate_order_bill
from rb.models import Table
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PosKioskOfferMixin:
    def setUpOfferFixtures(self):
        self.owner = User.objects.create_user(
            username='pos-offer-owner',
            email='pos-offer-owner@example.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='POS Offer Kitchen',
            slug='pos-offer-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='pos-offer-main',
            is_active=True,
            is_primary=True,
            accepts_takeaway=True,
        )
        self.category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='POS Burger',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=4,
            is_active=True,
        )
        now = timezone.now()
        self.offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='POS Ten Off',
            code='POSTEN',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=now,
            end_date=now + timedelta(days=365),
            is_active=True,
        )
        self.line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 2, 'addon_ids': []}],
        )
        self.client.force_authenticate(self.owner)

        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Front Kiosk',
            pin='123456',
            qr_secret='qr-secret-pos-offer',
            status=Kiosk.Status.ACTIVE,
        )
        self.kiosk_token = issue_kiosk_token(self.kiosk)


class PosOfferOrderTests(PosKioskOfferMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_pos_order_with_offer_code_applies_discount_and_persists(self):
        response = self.client.post(
            '/api/orders/pos/',
            {
                'branch_id': self.branch.id,
                'service_type': 'dine_in',
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 2}],
                'table_id': self.table.id,
                'idempotency_key': str(uuid.uuid4()),
                'offer_code': self.offer.code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        order = Order.objects.get(order_number=response.data['data']['order_number'])
        self.assertEqual(order.offer_id, self.offer.id)
        self.assertEqual(order.offer_code, self.offer.code)
        self.assertEqual(order.discount_amount, Decimal('40.00'))

    def test_manual_pos_discount_blocked_when_promo_offer_applied(self):
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=self.line_items,
            idempotency_key=str(uuid.uuid4()),
            table_id=self.table.id,
            offer=self.offer,
            offer_discount=Decimal('40.00'),
        )
        bill, _ = generate_order_bill(order)
        with self.assertRaises(ValueError) as ctx:
            apply_pos_bill_discount(
                bill=bill,
                user=self.owner,
                discount_type='percent',
                value=Decimal('5'),
                reason='Staff courtesy',
            )
        self.assertIn('promo code', str(ctx.exception).lower())


class KioskOfferOrderTests(PosKioskOfferMixin, APITestCase):
    def setUp(self):
        self.setUpOfferFixtures()

    def test_kiosk_order_with_offer_code_applies_discount_and_persists(self):
        kiosk_client = self.client.__class__()
        kiosk_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.kiosk_token}')
        response = kiosk_client.post(
            '/api/kiosk/orders/',
            {
                'service_type': 'takeaway',
                'items': [{'menu_item_id': self.menu_item.id, 'quantity': 2}],
                'idempotency_key': str(uuid.uuid4()),
                'offer_code': self.offer.code,
                'payment_method': 'cash',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        order = Order.objects.get(order_number=response.data['data']['order_number'])
        self.assertEqual(order.offer_id, self.offer.id)
        self.assertEqual(order.offer_code, self.offer.code)
        self.assertEqual(order.discount_amount, Decimal('40.00'))
