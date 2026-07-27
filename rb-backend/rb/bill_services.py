from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from rb.bill_snapshot_services import bill_amounts_from_order_snapshot
from rb.order_models import Bill, Order


def get_active_bill_for_order(order: Order) -> Bill | None:
    return Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).select_related('order', 'order__branch').first()


def generate_order_bill(order: Order) -> tuple[Bill, bool]:
    """Create or return existing bill for an order. Returns (bill, created).

    Tax amounts come from the order's engine snapshot — never flat pos_gst_percent.
    """
    existing = Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).first()
    if existing:
        return existing, False

    if order.status == Order.Status.CANCELLED:
        raise ValueError('Cannot generate bill for a cancelled order.')

    amounts = bill_amounts_from_order_snapshot(order)

    with transaction.atomic():
        bill = Bill.objects.create(
            order=order,
            subtotal=amounts['subtotal'],
            service_charge_percent=amounts['service_charge_percent'],
            service_charge_amount=amounts['service_charge_amount'],
            gst_percent=amounts['gst_percent'],
            gst_amount=amounts['gst_amount'],
            discount_amount=amounts['discount_amount'],
            delivery_fee=amounts['delivery_fee'],
            total=amounts['total'],
            status=Bill.Status.UNPAID,
        )
    return bill, True


def sync_bill_from_order_snapshot(bill: Bill, order: Order | None = None) -> Bill:
    """Refresh bill money fields from the order snapshot after discount/amend."""
    order = order or bill.order
    amounts = bill_amounts_from_order_snapshot(order)
    bill.subtotal = amounts['subtotal']
    bill.service_charge_percent = amounts['service_charge_percent']
    bill.service_charge_amount = amounts['service_charge_amount']
    bill.gst_percent = amounts['gst_percent']
    bill.gst_amount = amounts['gst_amount']
    bill.discount_amount = amounts['discount_amount']
    bill.delivery_fee = amounts['delivery_fee']
    bill.total = amounts['total']
    bill.save(
        update_fields=[
            'subtotal',
            'service_charge_percent',
            'service_charge_amount',
            'gst_percent',
            'gst_amount',
            'discount_amount',
            'delivery_fee',
            'total',
            'updated_at',
        ]
    )
    return bill


def mark_bill_paid(order: Order) -> None:
    now = timezone.now()
    for bill in Bill.objects.filter(order_id=order.pk, status=Bill.Status.UNPAID):
        bill.status = Bill.Status.PAID
        bill.amount_paid = bill.total
        bill.paid_at = now
        bill.save(update_fields=['status', 'amount_paid', 'paid_at', 'updated_at'])
