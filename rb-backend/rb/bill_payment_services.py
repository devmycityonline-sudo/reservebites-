from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from rb.order_models import Bill, BillPayment, Order
from rb.takeaway_services import log_order_status_change


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def _bill_amount_paid(bill: Bill) -> Decimal:
    total = BillPayment.objects.filter(bill_id=bill.pk).aggregate(total=Sum('amount'))['total']
    return _quantize(total or Decimal('0'))


def _bill_balance_due(bill: Bill) -> Decimal:
    paid = _bill_amount_paid(bill)
    remaining = _quantize(bill.total - paid)
    return remaining if remaining > Decimal('0') else Decimal('0')


def finalize_order_after_bill_paid(*, order: Order, user, payment_method: str | None = None):
    from rb.models import Table

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        if order.payment_status == Order.PaymentStatus.PAID:
            return order

        old_status = order.status
        if payment_method:
            order.payment_method = payment_method
        order.payment_status = Order.PaymentStatus.PAID
        order.status = Order.Status.COMPLETED
        order.picked_up_at = timezone.now()
        order.version += 1
        order.save(
            update_fields=[
                'payment_method',
                'payment_status',
                'status',
                'picked_up_at',
                'version',
                'updated_at',
            ]
        )
        log_order_status_change(order, old_status, order.status, changed_by=user)

        if order.table_number and order.service_type == Order.ServiceType.DINE_IN:
            Table.objects.filter(
                branch_id=order.branch_id,
                table_number=order.table_number,
                is_active=True,
            ).update(
                status=Table.Status.CLEANING,
                guest_count=0,
            )

        if order.service_type == Order.ServiceType.DRIVE_THROUGH:
            from rb.drive_through_services import sync_queue_status_from_order
            from rb.order_models import DriveThroughQueue

            order = Order.objects.select_related('queue_entry').get(pk=order.pk)
            sync_queue_status_from_order(order, DriveThroughQueue.Status.COLLECTED)

    return order


def record_bill_payment(
    *,
    bill: Bill,
    user,
    amount: Decimal,
    method: str,
    reference_number: str = '',
) -> tuple[BillPayment, Bill, Decimal]:
    if bill.status == Bill.Status.CANCELLED:
        raise ValueError('Bill is cancelled.')
    if bill.status == Bill.Status.PAID:
        raise ValueError('Bill is already paid.')

    normalized_method = (method or '').strip().lower()
    allowed = {choice for choice, _ in BillPayment.Method.choices}
    if normalized_method not in allowed:
        raise ValueError('Invalid payment method.')

    payment_amount = _quantize(Decimal(amount))
    if payment_amount <= Decimal('0'):
        raise ValueError('Amount must be greater than zero.')

    with transaction.atomic():
        bill = Bill.objects.select_for_update().select_related('order', 'order__branch').get(pk=bill.pk)
        if bill.status == Bill.Status.PAID:
            raise ValueError('Bill is already paid.')

        existing_paid = _bill_amount_paid(bill)
        balance_before = _quantize(bill.total - existing_paid)

        payment = BillPayment.objects.create(
            bill=bill,
            order=bill.order,
            amount=payment_amount,
            method=normalized_method,
            reference_number=(reference_number or '').strip(),
            recorded_by=user,
        )

        total_paid = _bill_amount_paid(bill)
        bill.amount_paid = total_paid
        change_due = Decimal('0')
        if total_paid >= bill.total:
            bill.status = Bill.Status.PAID
            bill.paid_at = timezone.now()
            change_due = _quantize(total_paid - bill.total)
        bill.save(update_fields=['amount_paid', 'status', 'paid_at', 'updated_at'])

        if bill.status == Bill.Status.PAID:
            finalize_order_after_bill_paid(
                order=bill.order,
                user=user,
                payment_method=normalized_method,
            )

    return payment, bill, change_due


def remove_bill_payment(*, payment: BillPayment) -> Bill:
    bill = payment.bill
    if bill.status == Bill.Status.PAID:
        raise ValueError('Cannot modify payments on a closed bill.')

    with transaction.atomic():
        BillPayment.objects.filter(pk=payment.pk).delete()
        bill = Bill.objects.select_for_update().get(pk=bill.pk)
        total_paid = _bill_amount_paid(bill)
        bill.amount_paid = total_paid
        bill.status = Bill.Status.UNPAID
        bill.paid_at = None
        bill.save(update_fields=['amount_paid', 'status', 'paid_at', 'updated_at'])

    return bill


def get_bill_payment_summary(bill: Bill) -> dict:
    total_paid = _bill_amount_paid(bill)
    balance_due = _bill_balance_due(bill)
    return {
        'total_paid': str(total_paid),
        'balance_due': str(balance_due),
        'is_fully_paid': bill.status == Bill.Status.PAID,
        'change_due': str(_quantize(total_paid - bill.total)) if total_paid > bill.total else '0.00',
    }
