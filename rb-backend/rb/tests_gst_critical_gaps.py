"""POS bill/discount/split snapshot fidelity + cancel tax-report reverse tests."""

from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem
from rb.bill_services import generate_order_bill
from rb.bill_serializers import BillSerializer
from rb.models import Branch, Restaurant, Table, User
from rb.order_models import Order, OrderItem
from rb.pos_discount_services import apply_pos_bill_discount
from rb.pos_services import build_pos_line_items, cancel_pos_order, create_pos_order
from rb.split_bill_services import create_split_bills
from rb.tax_models import CancelledInvoiceNumber, TaxCategory, TaxCategoryVersion
from rb.tax_refund_services import record_tax_refund_after_cancel

UserModel = get_user_model()


def _tax_report_total(client=None):
    """Sum tax_amount from admin tax report JSON aggregation."""
    from rb.order_models import Order as OrderModel
    from rb.tax_models import OrderFeeTaxLine

    item_total = sum(
        (
            i.tax_amount or Decimal('0')
            for i in OrderItem.objects.filter(
                tax_amount__gt=0,
                item_status=OrderItem.ItemStatus.ACTIVE,
            ).exclude(
                order__status__in={OrderModel.Status.CANCELLED, OrderModel.Status.REJECTED}
            )
        ),
        Decimal('0'),
    )
    fee_total = sum(
        (
            f.tax_amount or Decimal('0')
            for f in OrderFeeTaxLine.objects.filter(tax_amount__gt=0).exclude(
                order__status__in={OrderModel.Status.CANCELLED, OrderModel.Status.REJECTED}
            )
        ),
        Decimal('0'),
    )
    return (item_total + fee_total).quantize(Decimal('0.01'))


class PosBillingSnapshotChainTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.owner = UserModel.objects.create_user(
            username='pos-snap-owner',
            email='pos-snap@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Snap Rest',
            slug='snap-rest',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            gst_number='29AAAAA0000A1Z5',
            state='Karnataka',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='snap-main',
            is_active=True,
            state='Karnataka',
            # Flat rates must NOT appear in bill/discount/split after this fix
            pos_gst_percent=Decimal('5'),
            pos_service_charge_percent=Decimal('0'),
            pos_discount_auto_limit_percent=Decimal('50'),
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T9',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        self.food = TaxCategory.objects.create(
            name='Food 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.drink = TaxCategory.objects.create(
            name='Drink 18% + cess',
            hsn_sac_code='2202',
            applies_to='beverage',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.food,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.drink,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('12.00'),
            effective_from=self.now - timedelta(days=1),
        )
        cat = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.item_food = MenuItem.objects.create(
            category=cat,
            branch=self.branch,
            name='Thali',
            base_price=Decimal('100.00'),
            tax_category=self.food,
            tax_category_locked=True,
            is_active=True,
            is_available=True,
        )
        self.item_drink = MenuItem.objects.create(
            category=cat,
            branch=self.branch,
            name='Cola',
            base_price=Decimal('100.00'),
            tax_category=self.drink,
            tax_category_locked=True,
            is_active=True,
            is_available=True,
        )

    def test_bill_discount_split_trace_to_engine_snapshot(self):
        lines = build_pos_line_items(
            self.branch.id,
            [
                {'menu_item_id': self.item_food.id, 'quantity': 1},
                {'menu_item_id': self.item_drink.id, 'quantity': 1},
            ],
        )
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=lines,
            idempotency_key=str(uuid4()),
            table_id=self.table.id,
        )
        order.refresh_from_db()
        snap_cgst = order.cgst_amount
        snap_sgst = order.sgst_amount
        snap_igst = order.igst_amount
        snap_cess = order.cess_amount
        snap_tax = order.tax_amount

        # Food 5% of 100 = 5; drink 18% of 100 = 18 + 12 cess = 30; total tax 35
        self.assertEqual(snap_tax, Decimal('35.00'))
        self.assertEqual(snap_cess, Decimal('12.00'))
        self.assertGreater(snap_cgst, Decimal('0'))
        self.assertEqual(snap_igst, Decimal('0.00'))

        bill, created = generate_order_bill(order)
        self.assertTrue(created)
        self.assertEqual(bill.gst_amount, snap_tax)
        # Must not equal flat 5% of 200 (=10)
        self.assertNotEqual(bill.gst_amount, Decimal('10.00'))

        ser = BillSerializer(bill)
        self.assertEqual(Decimal(ser.data['cgst_amount']), snap_cgst)
        self.assertEqual(Decimal(ser.data['sgst_amount']), snap_sgst)
        self.assertEqual(Decimal(ser.data['igst_amount']), snap_igst)
        self.assertEqual(Decimal(ser.data['cess_amount']), snap_cess)

        # Flat ₹20 restaurant-funded discount via engine
        bill = apply_pos_bill_discount(
            bill=bill,
            user=self.owner,
            discount_type='flat',
            value=Decimal('20.00'),
            reason='Goodwill',
        )
        order.refresh_from_db()
        bill.refresh_from_db()
        self.assertEqual(bill.gst_amount, order.tax_amount)
        self.assertEqual(Decimal(BillSerializer(bill).data['cgst_amount']), order.cgst_amount)
        self.assertEqual(Decimal(BillSerializer(bill).data['cess_amount']), order.cess_amount)
        # Still not a flat 5% figure
        self.assertNotEqual(bill.gst_amount, Decimal('10.00'))
        self.assertNotEqual(bill.gst_amount, Decimal('9.00'))

    def test_three_way_split_uses_line_snapshots_not_flat_rate(self):
        lines = build_pos_line_items(
            self.branch.id,
            [
                {'menu_item_id': self.item_food.id, 'quantity': 2},
                {'menu_item_id': self.item_drink.id, 'quantity': 1},
            ],
        )
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=lines,
            idempotency_key=str(uuid4()),
            table_id=self.table.id,
        )
        generate_order_bill(order)
        apply_pos_bill_discount(
            bill=order.bill,
            user=self.owner,
            discount_type='flat',
            value=Decimal('10.00'),
            reason='Split test',
        )
        order.refresh_from_db()
        food_line = order.items.get(menu_item=self.item_food)
        drink_line = order.items.get(menu_item=self.item_drink)

        splits = create_split_bills(
            order=order,
            splits=[
                {'label': 'G1', 'items': [{'order_item_id': food_line.id, 'quantity': 1}]},
                {'label': 'G2', 'items': [{'order_item_id': food_line.id, 'quantity': 1}]},
                {'label': 'G3', 'items': [{'order_item_id': drink_line.id, 'quantity': 1}]},
            ],
        )
        self.assertEqual(len(splits), 3)
        # Sum of split GST must equal order tax (within 0.02 rounding)
        split_gst_sum = sum((s.gst_amount for s in splits), Decimal('0'))
        self.assertAlmostEqual(float(split_gst_sum), float(order.tax_amount), places=1)
        # Flat 5% of item subtotals would be wrong for drink line (18%+cess)
        drink_split = splits[2]
        self.assertGreater(drink_split.gst_amount, Decimal('5.00'))
        # Allocations carry cess from snapshot
        alloc = drink_split.item_allocations[0]
        self.assertGreater(Decimal(alloc['cess_amount']), Decimal('0'))


class CancelTaxReportReverseTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.admin = UserModel.objects.create_user(
            username='tax-refund-admin',
            email='tax-refund-admin@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Admin',
        )
        self.customer = UserModel.objects.create_user(
            username='tax-refund-cust',
            email='tax-refund-cust@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Customer',
        )
        self.owner = UserModel.objects.create_user(
            username='tax-refund-owner',
            email='tax-refund-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Refund Rest',
            slug='refund-rest',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            gst_number='29BBBBB0000B1Z5',
            state='Karnataka',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='refund-main',
            is_active=True,
            state='Karnataka',
            accepts_takeaway=True,
        )
        self.food = TaxCategory.objects.create(
            name='Refund Food',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.food,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        cat = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=cat,
            branch=self.branch,
            name='Meal',
            base_price=Decimal('200.00'),
            tax_category=self.food,
            tax_category_locked=True,
            is_active=True,
            is_available=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='R1',
            capacity=2,
            status=Table.Status.AVAILABLE,
        )

    def _make_pos_order(self):
        lines = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1}],
        )
        return create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=lines,
            idempotency_key=str(uuid4()),
            table_id=self.table.id,
        )

    def _assert_cancel_drops_report(self, cancel_fn):
        order = self._make_pos_order()
        order.refresh_from_db()
        invoice = order.invoice_number
        self.assertTrue(invoice)
        tax_before = order.tax_amount
        report_before = _tax_report_total()
        self.assertGreaterEqual(report_before, tax_before)

        cancel_fn(order)

        order.refresh_from_db()
        self.assertEqual(order.status, Order.Status.CANCELLED)
        self.assertEqual(order.invoice_number, invoice)
        report_after = _tax_report_total()
        self.assertEqual(report_after, report_before - tax_before)
        self.assertTrue(
            CancelledInvoiceNumber.objects.filter(
                branch=self.branch, invoice_number=invoice
            ).exists()
        )

    def test_pos_cancel_reduces_tax_report(self):
        def cancel(order):
            cancel_pos_order(order=order, user=self.owner, reason='POS cancel test')

        self._assert_cancel_drops_report(cancel)

    def test_customer_cancel_view_reduces_tax_report(self):
        order = self._make_pos_order()
        order.user = self.customer
        order.status = Order.Status.PENDING
        order.save(update_fields=['user', 'status'])
        invoice = order.invoice_number
        tax_before = order.tax_amount
        report_before = _tax_report_total()

        client = APIClient()
        client.force_authenticate(user=self.customer)
        resp = client.post(f'/api/orders/{order.order_number}/cancel/')
        self.assertEqual(resp.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.invoice_number, invoice)
        self.assertEqual(_tax_report_total(), report_before - tax_before)

    def test_record_tax_refund_after_cancel_helper(self):
        order = self._make_pos_order()
        invoice = order.invoice_number
        tax_before = order.tax_amount
        report_before = _tax_report_total()
        order.status = Order.Status.CANCELLED
        order.save(update_fields=['status'])
        reversed_tax = record_tax_refund_after_cancel(order, reason='helper')
        self.assertEqual(reversed_tax['tax_amount'], tax_before)
        self.assertEqual(order.invoice_number, invoice)
        self.assertEqual(_tax_report_total(), report_before - tax_before)

    def test_admin_tax_refund_full(self):
        order = self._make_pos_order()
        invoice = order.invoice_number
        tax_before = order.tax_amount
        report_before = _tax_report_total()

        client = APIClient()
        client.force_authenticate(user=self.admin)
        resp = client.post(
            f'/api/admin/orders/{order.id}/tax-refund/',
            {'mode': 'full', 'reason': 'Admin test refund'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp.content))
        data = resp.data.get('data') or resp.data
        self.assertTrue(data.get('invoice_preserved'))
        self.assertEqual(data.get('invoice_number'), invoice)
        order.refresh_from_db()
        self.assertEqual(order.status, Order.Status.CANCELLED)
        self.assertEqual(order.invoice_number, invoice)
        self.assertEqual(_tax_report_total(), report_before - tax_before)
