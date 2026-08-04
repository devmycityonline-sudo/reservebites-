"""GST E2E channel checks: settlement base, platform offers, kiosk invoice."""

import uuid
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from menu.models import MenuCategory
from rb.drive_through_services import compute_drive_through_totals
from rb.kiosk_auth import generate_qr_secret, issue_kiosk_token
from rb.models import Branch, Kiosk, Restaurant
from rb.offer_models import Offer
from rb.order_models import DriveThroughSettings, Order, TakeawaySettings
from rb.services.settlement_service import (
    generate_settlement_for_branch,
    settlement_base_for_order,
)
from rb.takeaway_services import (
    compute_takeaway_line_item,
    discount_pools_from_offer,
)
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class SettlementCommissionPretaxBaseTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='gst-settle-owner',
            email='gst-settle-owner@example.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='gst-settle-customer',
            email='gst-settle-customer@example.com',
            password='pass12345',
            role='customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='GST Settle Cafe',
            slug='gst-settle-cafe',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            commission_rate=Decimal('10.00'),
            approved_at=timezone.now() - timedelta(days=30),
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='gst-settle-main',
            is_primary=True,
            is_active=True,
        )

    def test_settlement_commission_uses_pretax_base(self):
        order = Order.objects.create(
            order_number='RBGSSETTLE1',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PICKED_UP,
            subtotal=Decimal('400.00'),
            tax_amount=Decimal('80.00'),
            platform_fee=Decimal('20.00'),
            packaging_fee=Decimal('10.00'),
            total_amount=Decimal('510.00'),
            restaurant_tax_amount=Decimal('20.00'),
            restaurant_revenue=Decimal('420.00'),
            picked_up_at=timezone.now(),
        )
        self.assertEqual(settlement_base_for_order(order), Decimal('420.00'))
        self.assertNotEqual(settlement_base_for_order(order), order.total_amount)

        week_start = timezone.localtime(order.picked_up_at).date()
        week_start = week_start - timedelta(days=week_start.weekday())
        week_end = week_start + timedelta(days=6)
        settlement = generate_settlement_for_branch(
            self.restaurant,
            self.branch,
            week_start,
            week_end,
        )
        self.assertIsNotNone(settlement)
        self.assertEqual(settlement.gross_revenue, Decimal('420.00'))
        self.assertEqual(settlement.commission_amount, Decimal('42.00'))


class PlatformFundedOfferGstBaseTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='gst-plat-owner',
            email='gst-plat-owner@example.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='GST Plat Kitchen',
            slug='gst-plat-kitchen',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            gst_number='29AAAAA0000A1Z5',
            state='Karnataka',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='gst-plat-main',
            is_active=True,
            is_primary=True,
            state='Karnataka',
            accepts_takeaway=True,
        )
        DriveThroughSettings.objects.create(
            branch=self.branch,
            is_enabled=True,
            lane_fee=Decimal('0'),
            platform_fee=Decimal('0'),
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='DT Burger',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
        )
        now = timezone.now()
        self.platform_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Platform Ten',
            code='PLAT10',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.FLAT,
            discount_value=Decimal('20.00'),
            discount_funded_by='platform',
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=30),
            is_active=True,
        )

    def test_platform_funded_offer_does_not_reduce_gst_base(self):
        line = compute_takeaway_line_item(self.menu_item, None, [], 1)
        line_items = [line]
        settings_obj = DriveThroughSettings.objects.get(branch=self.branch)

        _, _, _, _, _, baseline = compute_drive_through_totals(
            line_items,
            settings_obj,
            branch=self.branch,
        )
        rest_disc, plat_disc = discount_pools_from_offer(
            self.platform_offer,
            Decimal('20.00'),
        )
        self.assertEqual(rest_disc, Decimal('0'))
        self.assertEqual(plat_disc, Decimal('20.00'))

        _, _, _, _, _, with_offer = compute_drive_through_totals(
            line_items,
            settings_obj,
            branch=self.branch,
            restaurant_funded_discount=rest_disc,
            platform_funded_discount=plat_disc,
        )
        self.assertEqual(with_offer.taxable_value, baseline.taxable_value)
        self.assertEqual(with_offer.restaurant.taxable_value, baseline.restaurant.taxable_value)
        self.assertEqual(with_offer.platform_funded_discount, Decimal('20.00'))


class KioskInvoiceOutsideAtomicTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='gst-kiosk-owner',
            email='gst-kiosk-owner@example.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='GST Kiosk Place',
            slug='gst-kiosk-place',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            gst_number='29BBBBB0000B1Z5',
            state='Karnataka',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='gst-kiosk-main',
            is_active=True,
            is_primary=True,
            state='Karnataka',
            accepts_takeaway=True,
        )
        TakeawaySettings.objects.create(branch=self.branch, is_enabled=True, auto_accept=True)
        self.kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Front',
            pin='123456',
            qr_secret=generate_qr_secret(),
            status=Kiosk.Status.ACTIVE,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Kiosk Wrap',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )
        self.device = APIClient()
        self.device.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(self.kiosk)}')

    def test_kiosk_invoice_outside_atomic(self):
        payload = {
            'service_type': 'takeaway',
            'items': [{'menu_item_id': self.menu_item.id, 'quantity': 1}],
            'payment_method': 'cash',
            'idempotency_key': str(uuid.uuid4()),
        }
        response = self.device.post('/api/kiosk/orders/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order_id = response.data.get('data', response.data).get('id') or response.data.get('id')
        if order_id is None:
            order = Order.objects.filter(branch=self.branch, order_source=Order.OrderSource.KIOSK).latest('id')
        else:
            order = Order.objects.get(pk=order_id)
        self.assertTrue(order.invoice_number)
        self.assertTrue(order.invoice_financial_year)
        self.assertGreater(order.tax_amount, Decimal('0'))
        self.assertGreater(order.restaurant_revenue, Decimal('0'))
