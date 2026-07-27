"""Refund helpers that reverse snapshotted GST — never recompute current rates."""

from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from rb.order_models import Order, OrderItem
from rb.tax_engine import log_cancelled_invoice_number, q2, reverse_snapshotted_tax
from rb.tax_models import OrderFeeTaxLine


def _snapshot_values_for_order(order: Order) -> list[dict]:
    """Active item + fee line snapshots (exact amounts charged)."""
    snaps = list(
        order.items.filter(item_status=OrderItem.ItemStatus.ACTIVE).values(
            'taxable_value',
            'cgst_amount',
            'sgst_amount',
            'igst_amount',
            'cess_amount',
            'tax_amount',
        )
    )
    for fee in OrderFeeTaxLine.objects.filter(order_id=order.pk).values(
        'taxable_value',
        'cgst_amount',
        'sgst_amount',
        'igst_amount',
        'cess_amount',
        'tax_amount',
    ):
        snaps.append(fee)
    return snaps


def refund_order_tax_snapshot(order: Order) -> dict[str, Decimal]:
    """Full refund: reverse exact tax amounts stored on order_items + fee lines.

    Does not mutate line snapshots (invoice history). TaxCollectedReportView
    excludes cancelled orders so reversed tax drops out of collected totals.
    """
    return reverse_snapshotted_tax(_snapshot_values_for_order(order))


def cancel_order_preserving_invoice(order: Order, *, reason: str = '', user=None) -> dict[str, Decimal]:
    """Mark cancelled, preserve invoice number (log gap), return reversed tax totals."""
    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        reversed_tax = refund_order_tax_snapshot(order)
        if order.invoice_number:
            log_cancelled_invoice_number(
                branch=order.branch,
                invoice_number=order.invoice_number,
                order=order,
                reason=reason or 'Order cancelled',
            )
        if order.status != Order.Status.CANCELLED:
            order.status = Order.Status.CANCELLED
            order.cancelled_at = timezone.now()
            order.cancelled_reason = (reason or '')[:255]
            update_fields = ['status', 'cancelled_at', 'cancelled_reason', 'updated_at']
            if user is not None and hasattr(order, 'cancelled_by_id'):
                order.cancelled_by = user
                update_fields.append('cancelled_by')
            order.save(update_fields=update_fields)
        return reversed_tax


def record_tax_refund_after_cancel(order: Order, *, reason: str = '') -> dict[str, Decimal]:
    """Call after an existing cancel path sets status=CANCELLED.

    Logs cancelled invoice number (idempotent) and returns reversed snapshot totals.
    """
    order.refresh_from_db()
    reversed_tax = refund_order_tax_snapshot(order)
    if order.invoice_number and order.branch_id:
        log_cancelled_invoice_number(
            branch=order.branch,
            invoice_number=order.invoice_number,
            order=order,
            reason=reason or order.cancelled_reason or 'Order cancelled',
        )
    return reversed_tax


def remove_order_item_using_snapshot(order_item: OrderItem) -> Order:
    """
    Partial removal: zero the line using its original snapshotted rates (already stored).
    Recompute order header totals from remaining active lines' snapshots — not live rates.
    """
    order = order_item.order
    with transaction.atomic():
        order_item.item_status = OrderItem.ItemStatus.CANCELLED
        order_item.removed_at = timezone.now()
        order_item.save(update_fields=['item_status', 'removed_at'])

        active = order.items.filter(item_status=OrderItem.ItemStatus.ACTIVE)
        item_snaps = list(
            active.values(
                'taxable_value',
                'cgst_amount',
                'sgst_amount',
                'igst_amount',
                'cess_amount',
                'tax_amount',
            )
        )
        # Keep fee lines on the order (still liable) when only an item is removed
        fee_snaps = list(
            OrderFeeTaxLine.objects.filter(order_id=order.pk).values(
                'taxable_value',
                'cgst_amount',
                'sgst_amount',
                'igst_amount',
                'cess_amount',
                'tax_amount',
            )
        )
        totals = reverse_snapshotted_tax(item_snaps + fee_snaps)
        order.taxable_value = totals['taxable_value']
        order.cgst_amount = totals['cgst_amount']
        order.sgst_amount = totals['sgst_amount']
        order.igst_amount = totals['igst_amount']
        order.cess_amount = totals['cess_amount']
        order.tax_amount = totals['tax_amount']
        item_subtotal = q2(sum((i.item_total for i in active), Decimal('0')))
        order.subtotal = item_subtotal
        order.total_amount = q2(
            item_subtotal
            - (order.discount_amount or 0)
            - (order.loyalty_discount_amount or 0)
            + (order.delivery_fee or 0)
            + (order.packaging_fee or 0)
            + (order.platform_fee or 0)
            + order.tax_amount
        )
        order.save()
    return order
