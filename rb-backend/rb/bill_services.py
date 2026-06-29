from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from rb.order_models import Bill, Order, OrderItem


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def _order_subtotal(order: Order) -> Decimal:
    items = OrderItem.objects.filter(
        order_id=order.pk,
        item_status=OrderItem.ItemStatus.ACTIVE,
    )
    return _quantize(sum((item.item_total for item in items), Decimal('0')))


def _resolve_discount(order: Order) -> Decimal:
    return _quantize(order.discount_amount or Decimal('0'))


def generate_order_bill(order: Order) -> tuple[Bill, bool]:
    """Create or return existing bill for an order. Returns (bill, created)."""
    existing = Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).first()
    if existing:
        return existing, False

    if order.status == Order.Status.CANCELLED:
        raise ValueError('Cannot generate bill for a cancelled order.')

    branch = order.branch
    service_charge_percent = branch.pos_service_charge_percent or Decimal('0')
    gst_percent = branch.pos_gst_percent or Decimal('5')

    subtotal = _order_subtotal(order)
    service_charge_amount = _quantize(subtotal * service_charge_percent / Decimal('100'))
    taxable = subtotal + service_charge_amount
    gst_amount = _quantize(taxable * gst_percent / Decimal('100'))
    discount_amount = _resolve_discount(order)
    delivery_fee = _quantize(order.delivery_fee or Decimal('0'))
    extras = delivery_fee + (order.platform_fee or Decimal('0'))
    total = _quantize(subtotal + service_charge_amount + gst_amount + extras - discount_amount)
    if total < Decimal('0'):
        total = Decimal('0')

    with transaction.atomic():
        bill = Bill.objects.create(
            order=order,
            subtotal=subtotal,
            service_charge_percent=service_charge_percent,
            service_charge_amount=service_charge_amount,
            gst_percent=gst_percent,
            gst_amount=gst_amount,
            discount_amount=discount_amount,
            delivery_fee=delivery_fee,
            total=total,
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
