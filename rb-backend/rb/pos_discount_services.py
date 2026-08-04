from decimal import Decimal

from django.contrib.auth.hashers import check_password
from django.db import transaction

from rb.bill_services import sync_bill_from_order_snapshot
from rb.bill_snapshot_services import active_line_dicts_for_order
from rb.order_models import Bill, Order
from rb.tax_engine import compute_order_tax
from rb.tax_services import build_tax_lines_from_order_item_dicts, compute_and_apply_order_tax

MANAGER_PIN_ERROR = 'Manager approval is required for this discount.'


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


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
    """Apply POS manual discount via shared GST engine (restaurant-funded)."""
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

    line_dicts = active_line_dicts_for_order(order)
    if not line_dicts:
        raise ValueError('Order has no active items.')

    branch_state = getattr(branch, 'state', None) or getattr(
        getattr(branch, 'restaurant', None), 'state', None
    )
    restaurant_gstin = getattr(getattr(branch, 'restaurant', None), 'gst_number', '') or ''
    delivery_fee = order.delivery_fee or Decimal('0')
    packaging_fee = getattr(order, 'packaging_fee', None) or Decimal('0')
    platform_fee = order.platform_fee or Decimal('0')

    baseline = compute_order_tax(
        lines=build_tax_lines_from_order_item_dicts(line_dicts),
        restaurant_funded_discount=Decimal('0'),
        platform_funded_discount=Decimal('0'),
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        platform_fee=platform_fee,
        branch_state=branch_state,
        restaurant_gstin=restaurant_gstin,
    )
    pre_discount_total = baseline.total_amount
    subtotal = baseline.subtotal

    if normalized_value <= Decimal('0'):
        discount_amount = Decimal('0')
        stored_type = ''
        stored_value = Decimal('0')
        stored_reason = ''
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
            subtotal=subtotal,
        )
        if _manager_pin_required(branch=branch, effective_percent=effective_percent):
            _validate_manager_pin(branch=branch, manager_pin=manager_pin)

        stored_type = normalized_type
        stored_value = normalized_value
        stored_reason = normalized_reason

    with transaction.atomic():
        bill = Bill.objects.select_for_update().select_related('order', 'order__branch').get(pk=bill.pk)
        order = Order.objects.select_for_update().get(pk=bill.order_id)

        # POS manual / bill-level discounts are explicitly restaurant-funded
        # (discount_funded_by='restaurant') — not inferred from legacy discount_amount alone.
        tax_result = compute_and_apply_order_tax(
            order=order,
            line_dicts=active_line_dicts_for_order(order),
            restaurant_funded_discount=discount_amount,
            platform_funded_discount=Decimal('0'),
            delivery_fee=delivery_fee,
            packaging_fee=packaging_fee,
            platform_fee=platform_fee,
            assign_invoice=False,
        )
        from rb.order_models import OrderItem
        from rb.takeaway_services import apply_line_tax_snapshots

        items = list(
            order.items.filter(item_status=OrderItem.ItemStatus.ACTIVE).select_related(
                'menu_item', 'variant'
            )
        )
        apply_line_tax_snapshots(items, tax_result)
        order.save()

        bill.discount_type = stored_type
        bill.discount_value = stored_value
        bill.discount_reason = stored_reason
        bill.discount_amount = discount_amount
        bill.save(
            update_fields=[
                'discount_type',
                'discount_value',
                'discount_reason',
                'discount_amount',
                'updated_at',
            ],
        )
        sync_bill_from_order_snapshot(bill, order)

    return Bill.objects.select_related('order', 'order__branch').get(pk=bill.pk)
