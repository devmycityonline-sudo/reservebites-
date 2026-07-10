from decimal import Decimal

from django.contrib.auth.hashers import check_password
from django.db import transaction

from rb.order_models import Bill, Order
from rb.order_totals_services import compute_pos_order_totals, order_active_subtotal

MANAGER_PIN_ERROR = 'Manager approval is required for this discount.'


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def _pre_discount_total(totals) -> Decimal:
    return _quantize(
        totals.subtotal
        + totals.service_charge_amount
        + totals.gst_amount
        + totals.delivery_fee
        + totals.platform_fee,
    )


def _effective_discount_percent(*, discount_type: str, value: Decimal, subtotal: Decimal) -> Decimal:
    if discount_type == 'percent':
        return value
    if subtotal <= Decimal('0'):
        return Decimal('100')
    return _quantize(value / subtotal * Decimal('100'))


def _resolve_discount_amount(
    *,
    discount_type: str,
    value: Decimal,
    pre_discount_total: Decimal,
) -> Decimal:
    if value <= Decimal('0'):
        return Decimal('0')
    if discount_type == 'percent':
        return _quantize(pre_discount_total * value / Decimal('100'))
    return _quantize(value)


def _manager_pin_required(*, branch, effective_percent: Decimal) -> bool:
    limit = Decimal(str(branch.pos_discount_auto_limit_percent or 10))
    return effective_percent >= limit


def _validate_manager_pin(*, branch, manager_pin: str) -> None:
    # Shared branch secret — audit trail records submitting staff, not which manager typed the PIN.
    if not branch.pos_manager_pin:
        raise PermissionError(MANAGER_PIN_ERROR)
    if not manager_pin or not check_password(manager_pin, branch.pos_manager_pin):
        raise PermissionError(MANAGER_PIN_ERROR)


def apply_pos_bill_discount(
    *,
    bill: Bill,
    user,
    discount_type: str,
    value: Decimal,
    reason: str,
    manager_pin: str = '',
) -> Bill:
    if bill.status != Bill.Status.UNPAID:
        raise ValueError('Cannot modify discount after payment.')

    from rb.bill_payment_services import _bill_amount_paid

    if _bill_amount_paid(bill) > Decimal('0'):
        raise ValueError('Cannot modify discount after payments have been recorded.')

    order = bill.order
    branch = order.branch
    if order.offer_id:
        raise ValueError(
            'This order already has a promo code applied. '
            'Remove the promo offer before applying a manual discount.'
        )

    normalized_type = (discount_type or '').strip().lower()
    normalized_value = _quantize(Decimal(value))
    normalized_reason = (reason or '').strip()

    base_totals = compute_pos_order_totals(
        branch=branch,
        subtotal=order_active_subtotal(order),
        discount_amount=Decimal('0'),
        delivery_fee=order.delivery_fee or Decimal('0'),
        platform_fee=order.platform_fee or Decimal('0'),
    )
    pre_discount_total = _pre_discount_total(base_totals)

    if normalized_value <= Decimal('0'):
        final_totals = base_totals
        stored_type = ''
        stored_value = Decimal('0')
        stored_reason = ''
        stored_amount = Decimal('0')
    else:
        if normalized_type not in {'percent', 'flat'}:
            raise ValueError('Discount type must be percent or flat.')
        if not normalized_reason:
            raise ValueError('Discount reason is required.')

        discount_amount = _resolve_discount_amount(
            discount_type=normalized_type,
            value=normalized_value,
            pre_discount_total=pre_discount_total,
        )
        if discount_amount <= Decimal('0'):
            raise ValueError('Discount value must be greater than zero.')
        if discount_amount > pre_discount_total:
            raise ValueError('Discount cannot exceed the bill total.')

        effective_percent = _effective_discount_percent(
            discount_type=normalized_type,
            value=normalized_value,
            subtotal=base_totals.subtotal,
        )
        if _manager_pin_required(branch=branch, effective_percent=effective_percent):
            _validate_manager_pin(branch=branch, manager_pin=manager_pin)

        final_totals = compute_pos_order_totals(
            branch=branch,
            subtotal=base_totals.subtotal,
            discount_amount=discount_amount,
            delivery_fee=base_totals.delivery_fee,
            platform_fee=base_totals.platform_fee,
        )
        if final_totals.total < Decimal('0'):
            raise ValueError('Discount would make the bill total negative.')

        stored_type = normalized_type
        stored_value = normalized_value
        stored_reason = normalized_reason
        stored_amount = discount_amount

    with transaction.atomic():
        bill = Bill.objects.select_for_update().select_related('order', 'order__branch').get(pk=bill.pk)
        order = Order.objects.select_for_update().get(pk=bill.order_id)

        bill.discount_type = stored_type
        bill.discount_value = stored_value
        bill.discount_reason = stored_reason
        bill.discount_amount = stored_amount
        bill.total = final_totals.total
        bill.save(
            update_fields=[
                'discount_type',
                'discount_value',
                'discount_reason',
                'discount_amount',
                'total',
                'updated_at',
            ],
        )

        order.discount_amount = stored_amount
        order.total_amount = final_totals.total
        order.save(update_fields=['discount_amount', 'total_amount', 'updated_at'])

    return Bill.objects.select_related('order', 'order__branch').get(pk=bill.pk)
