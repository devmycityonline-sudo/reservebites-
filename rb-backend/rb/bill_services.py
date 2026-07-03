from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from rb.order_models import Bill, Order
from rb.order_totals_services import compute_pos_order_totals_from_order


def get_active_bill_for_order(order: Order) -> Bill | None:
    return Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).select_related('order', 'order__branch').first()


def generate_order_bill(order: Order) -> tuple[Bill, bool]:
    """Create or return existing bill for an order. Returns (bill, created)."""
    existing = Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).first()
    if existing:
        return existing, False

    if order.status == Order.Status.CANCELLED:
        raise ValueError('Cannot generate bill for a cancelled order.')

    totals = compute_pos_order_totals_from_order(order)

    with transaction.atomic():
        bill = Bill.objects.create(
            order=order,
            subtotal=totals.subtotal,
            service_charge_percent=totals.service_charge_percent,
            service_charge_amount=totals.service_charge_amount,
            gst_percent=totals.gst_percent,
            gst_amount=totals.gst_amount,
            discount_amount=totals.discount_amount,
            delivery_fee=totals.delivery_fee,
            total=totals.total,
            status=Bill.Status.UNPAID,
        )
    return bill, True


def mark_bill_paid(order: Order) -> None:
    now = timezone.now()
    for bill in Bill.objects.filter(order_id=order.pk, status=Bill.Status.UNPAID):
        bill.status = Bill.Status.PAID
        bill.amount_paid = bill.total
        bill.paid_at = now
        bill.save(update_fields=['status', 'amount_paid', 'paid_at', 'updated_at'])
