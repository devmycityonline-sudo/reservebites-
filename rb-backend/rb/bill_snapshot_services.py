"""Bill amounts from order tax snapshots — never recompute flat GST."""

from __future__ import annotations

from decimal import Decimal

from rb.order_models import Order, OrderItem
from rb.order_totals_services import order_active_subtotal

ZERO = Decimal('0.00')


def _q(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(Decimal('0.01'))


def service_charge_amount_from_order(order: Order) -> Decimal:
    """Service charge taxable base from fee-line snapshot, if present."""
    from rb.tax_models import OrderFeeTaxLine

    qs = OrderFeeTaxLine.objects.filter(order_id=order.pk, fee_type='service')
    return _q(sum((line.taxable_value for line in qs), ZERO))


def bill_amounts_from_order_snapshot(order: Order) -> dict:
    """
    Format bill totals from the order's already-snapshotted GST fields.

    Do not call compute_pos_order_totals / flat pos_gst_percent here.
    """
    subtotal = order.subtotal if order.subtotal is not None else order_active_subtotal(order)
    if subtotal is None:
        subtotal = order_active_subtotal(order)
    subtotal = _q(subtotal)
    service_charge_amount = service_charge_amount_from_order(order)
    branch = order.branch
    service_charge_percent = Decimal(str(getattr(branch, 'pos_service_charge_percent', None) or 0))
    gst_amount = _q(order.tax_amount or ZERO)
    discount_amount = _q(order.discount_amount or ZERO)
    delivery_fee = _q(order.delivery_fee or ZERO)
    total = _q(order.total_amount or ZERO)
    return {
        'subtotal': subtotal,
        'service_charge_percent': _q(service_charge_percent),
        'service_charge_amount': service_charge_amount,
        'gst_percent': ZERO,  # mixed categories — not a single flat %
        'gst_amount': gst_amount,
        'discount_amount': discount_amount,
        'delivery_fee': delivery_fee,
        'total': total,
        'cgst_amount': _q(order.cgst_amount or ZERO),
        'sgst_amount': _q(order.sgst_amount or ZERO),
        'igst_amount': _q(order.igst_amount or ZERO),
        'cess_amount': _q(order.cess_amount or ZERO),
    }


def active_line_dicts_for_order(order: Order) -> list[dict]:
    items = OrderItem.objects.filter(
        order_id=order.pk,
        item_status=OrderItem.ItemStatus.ACTIVE,
    ).select_related('menu_item', 'variant')
    return [
        {
            'menu_item': i.menu_item,
            'variant': i.variant,
            'menu_item_name': i.menu_item_name,
            'item_total': i.item_total,
            'quantity': i.quantity,
        }
        for i in items
    ]
