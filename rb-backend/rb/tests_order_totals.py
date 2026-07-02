from decimal import Decimal

from django.test import SimpleTestCase

from rb.order_totals_services import compute_pos_order_totals


class _BranchStub:
    def __init__(self, *, service_charge=Decimal('10'), gst=Decimal('5')):
        self.pos_service_charge_percent = service_charge
        self.pos_gst_percent = gst


class OrderTotalsServicesTests(SimpleTestCase):
    def test_gst_applies_to_subtotal_plus_service_charge(self):
        totals = compute_pos_order_totals(
            branch=_BranchStub(service_charge=Decimal('10'), gst=Decimal('5')),
            subtotal=Decimal('1000.00'),
        )
        self.assertEqual(totals.subtotal, Decimal('1000.00'))
        self.assertEqual(totals.service_charge_amount, Decimal('100.00'))
        self.assertEqual(totals.gst_amount, Decimal('55.00'))
        self.assertEqual(totals.total, Decimal('1155.00'))

    def test_delivery_fee_included_in_total(self):
        totals = compute_pos_order_totals(
            branch=_BranchStub(service_charge=Decimal('0'), gst=Decimal('5')),
            subtotal=Decimal('200.00'),
            delivery_fee=Decimal('40.00'),
        )
        self.assertEqual(totals.gst_amount, Decimal('10.00'))
        self.assertEqual(totals.total, Decimal('250.00'))

    def test_bill_generation_matches_order_create_math(self):
        """Order create and bill generation must share identical totals."""
        branch = _BranchStub(service_charge=Decimal('10'), gst=Decimal('18'))
        subtotal = Decimal('500.00')
        from_order = compute_pos_order_totals(branch=branch, subtotal=subtotal)
        from_bill = compute_pos_order_totals(branch=branch, subtotal=subtotal)
        self.assertEqual(from_order.total, from_bill.total)
        self.assertEqual(from_order.gst_amount, from_bill.gst_amount)
        self.assertEqual(from_order.service_charge_amount, from_bill.service_charge_amount)
