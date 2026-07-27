from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from rb.bill_payment_services import finalize_order_after_bill_paid
from rb.order_models import Bill, Order, OrderAmendment, OrderItem, SplitBill, SplitBillPayment
from rb.tax_models import OrderFeeTaxLine


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


ZERO = Decimal('0.00')


def _active_order_items(order: Order):
    return OrderItem.objects.filter(
        order_id=order.pk,
        item_status=OrderItem.ItemStatus.ACTIVE,
    )


def _split_amount_paid(split_bill: SplitBill) -> Decimal:
    total = SplitBillPayment.objects.filter(split_bill_id=split_bill.pk).aggregate(
        total=Sum('amount'),
    )['total']
    return _quantize(total or Decimal('0'))


def _split_balance_due(split_bill: SplitBill) -> Decimal:
    paid = _split_amount_paid(split_bill)
    remaining = _quantize(split_bill.total - paid)
    return remaining if remaining > Decimal('0') else Decimal('0')


def order_has_stale_splits(order: Order) -> bool:
    if not order.is_split:
        return False
    last_amend = OrderAmendment.objects.filter(order_id=order.pk).order_by('-amended_at').first()
    if not last_amend:
        return False
    last_split = SplitBill.objects.filter(parent_order_id=order.pk).order_by('-created_at').first()
    if not last_split:
        return False
    return last_amend.amended_at > last_split.created_at


def _line_share(item: OrderItem, qty: int) -> Decimal:
    if item.quantity <= 0:
        return ZERO
    return Decimal(qty) / Decimal(item.quantity)


def create_split_bills(*, order: Order, splits: list[dict]):
    """Split bills by allocating snapshotted per-line tax — never flat pos_gst_percent."""
    if order.service_type != Order.ServiceType.DINE_IN:
        raise ValueError('Split bill is only available for dine-in orders.')
    if order.status == Order.Status.CANCELLED:
        raise ValueError('Cannot split a cancelled order.')
    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValueError('Order is already fully paid.')
    if len(splits) < 2:
        raise ValueError('At least 2 splits are required.')
    if len(splits) > 8:
        raise ValueError('Maximum 8 splits allowed.')

    items_by_id = {
        item.pk: item
        for item in _active_order_items(order).select_related('menu_item', 'variant')
    }
    if not items_by_id:
        raise ValueError('Order has no active items to split.')

    allocated: dict[int, int] = {pk: 0 for pk in items_by_id}

    for split in splits:
        if not split.get('items'):
            raise ValueError('Each split must have at least one item.')
        for row in split['items']:
            oid = int(row['order_item_id'])
            qty = int(row['quantity'])
            if oid not in items_by_id:
                raise ValueError(f'Order item {oid} does not belong to this order.')
            if qty <= 0:
                raise ValueError('Allocated quantity must be positive.')
            allocated[oid] += qty

    for oid, item in items_by_id.items():
        if allocated[oid] != item.quantity:
            raise ValueError(
                f'Item "{item.menu_item_name}" must be fully allocated '
                f'({allocated[oid]} / {item.quantity}).',
            )

    order_subtotal = _quantize(sum((i.item_total for i in items_by_id.values()), ZERO))
    fee_tax_total = _quantize(
        sum(
            (line.tax_amount for line in OrderFeeTaxLine.objects.filter(order_id=order.pk)),
            ZERO,
        )
    )
    order_discount = _quantize(order.discount_amount or ZERO)
    # Service charge amount already baked into fee lines if present; display amount only
    from rb.bill_snapshot_services import service_charge_amount_from_order

    order_service = service_charge_amount_from_order(order)

    created_splits: list[SplitBill] = []

    with transaction.atomic():
        SplitBill.objects.filter(
            parent_order_id=order.pk,
            status=SplitBill.Status.UNPAID,
        ).delete()

        for index, split in enumerate(splits, start=1):
            split_subtotal = Decimal('0')
            split_gst = Decimal('0')
            allocations = []
            for row in split['items']:
                item = items_by_id[int(row['order_item_id'])]
                qty = int(row['quantity'])
                share = _line_share(item, qty)
                unit_total = item.unit_price + (item.addons_total or Decimal('0'))
                line_total = _quantize(unit_total * qty)
                split_subtotal += line_total
                # Proportional snapshotted tax from this line (CGST/SGST/IGST/cess included)
                split_gst += _quantize((item.tax_amount or ZERO) * share)
                allocations.append({
                    'order_item_id': item.pk,
                    'quantity_allocated': qty,
                    'menu_item_name': item.menu_item_name,
                    'variant_name': item.variant_name or '',
                    'unit_price': str(item.unit_price),
                    'line_total': str(line_total),
                    'cgst_amount': str(_quantize((item.cgst_amount or ZERO) * share)),
                    'sgst_amount': str(_quantize((item.sgst_amount or ZERO) * share)),
                    'igst_amount': str(_quantize((item.igst_amount or ZERO) * share)),
                    'cess_amount': str(_quantize((item.cess_amount or ZERO) * share)),
                    'tax_amount': str(_quantize((item.tax_amount or ZERO) * share)),
                })

            split_subtotal = _quantize(split_subtotal)
            ratio = (split_subtotal / order_subtotal) if order_subtotal > 0 else ZERO
            # Allocate order-level fee tax + discount by subtotal ratio
            split_gst = _quantize(split_gst + fee_tax_total * ratio)
            split_service = _quantize(order_service * ratio)
            split_discount = _quantize(order_discount * ratio)
            split_total = _quantize(split_subtotal + split_service + split_gst - split_discount)
            if split_total < ZERO:
                split_total = ZERO

            sb = SplitBill.objects.create(
                parent_order=order,
                split_index=index,
                label=(split.get('label') or f'Guest {index}').strip(),
                item_allocations=allocations,
                subtotal=split_subtotal,
                service_charge_amount=split_service,
                gst_amount=split_gst,
                delivery_fee=Decimal('0'),
                discount_amount=split_discount,
                total=split_total,
            )
            created_splits.append(sb)

        order.is_split = True
        order.save(update_fields=['is_split', 'updated_at'])

        Bill.objects.filter(order_id=order.pk, status=Bill.Status.UNPAID).update(
            status=Bill.Status.VOIDED,
        )

    return created_splits


def record_split_bill_payment(
    *,
    split_bill: SplitBill,
    user,
    amount: Decimal,
    method: str,
    reference_number: str = '',
):
    if split_bill.status == SplitBill.Status.CANCELLED:
        raise ValueError('Split bill is cancelled.')
    if split_bill.status == SplitBill.Status.PAID:
        raise ValueError('Split bill is already paid.')

    order = split_bill.parent_order
    if order_has_stale_splits(order):
        raise ValueError('Order was amended after split. Please re-split before collecting payment.')

    normalized_method = (method or '').strip().lower()
    allowed = {c for c, _ in SplitBillPayment.Method.choices}
    if normalized_method not in allowed:
        raise ValueError('Invalid payment method.')

    payment_amount = _quantize(Decimal(amount))
    if payment_amount <= Decimal('0'):
        raise ValueError('Amount must be greater than zero.')

    change_due = Decimal('0')

    with transaction.atomic():
        split_bill = SplitBill.objects.select_for_update().select_related('parent_order').get(
            pk=split_bill.pk,
        )
        balance = _split_balance_due(split_bill)
        if payment_amount > balance and balance > Decimal('0'):
            pass  # allow overpay for cash change
        elif balance <= Decimal('0') and split_bill.status == SplitBill.Status.PAID:
            raise ValueError('Split bill is already paid.')

        payment = SplitBillPayment.objects.create(
            split_bill=split_bill,
            amount=payment_amount,
            method=normalized_method,
            reference_number=(reference_number or '').strip(),
            recorded_by=user,
        )

        total_paid = _split_amount_paid(split_bill)
        split_bill.amount_paid = total_paid
        if total_paid >= split_bill.total:
            split_bill.status = SplitBill.Status.PAID
            split_bill.paid_at = timezone.now()
            change_due = _quantize(total_paid - split_bill.total)
        split_bill.save(update_fields=['amount_paid', 'status', 'paid_at', 'updated_at'])

        order = split_bill.parent_order
        all_splits = SplitBill.objects.filter(parent_order_id=order.pk).exclude(
            status=SplitBill.Status.CANCELLED,
        )
        if all(s.status == SplitBill.Status.PAID for s in all_splits):
            finalize_order_after_bill_paid(
                order=order,
                user=user,
                payment_method=normalized_method,
            )

    return payment, split_bill, change_due


def remove_split_bill_payment(*, payment: SplitBillPayment) -> SplitBill:
    split_bill = payment.split_bill
    if split_bill.status == SplitBill.Status.PAID:
        raise ValueError('Cannot modify payments on a closed split bill.')

    with transaction.atomic():
        SplitBillPayment.objects.filter(pk=payment.pk).delete()
        split_bill = SplitBill.objects.select_for_update().get(pk=split_bill.pk)
        total_paid = _split_amount_paid(split_bill)
        split_bill.amount_paid = total_paid
        split_bill.status = SplitBill.Status.UNPAID
        split_bill.paid_at = None
        split_bill.save(update_fields=['amount_paid', 'status', 'paid_at', 'updated_at'])

    return split_bill


def get_split_bills_summary(order: Order) -> dict:
    splits = SplitBill.objects.filter(parent_order_id=order.pk).exclude(
        status=SplitBill.Status.CANCELLED,
    )
    total_paid = _quantize(sum((_split_amount_paid(s) for s in splits), Decimal('0')))
    total_outstanding = _quantize(
        sum((_split_balance_due(s) for s in splits if s.status != SplitBill.Status.PAID), Decimal('0')),
    )
    return {
        'total_splits': splits.count(),
        'total_paid': str(total_paid),
        'total_outstanding': str(total_outstanding),
        'all_paid': splits.exists() and all(s.status == SplitBill.Status.PAID for s in splits),
        'stale_after_amend': order_has_stale_splits(order),
    }
