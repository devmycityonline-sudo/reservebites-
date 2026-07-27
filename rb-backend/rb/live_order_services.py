"""Expire unattended pending live-channel orders that sat too long in New."""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from rb.order_models import Order, OrderStatusLog

LIVE_SERVICE_TYPES = (
    Order.ServiceType.DELIVERY,
    Order.ServiceType.TAKEAWAY,
    Order.ServiceType.DRIVE_THROUGH,
    Order.ServiceType.DINE_IN,
)

# Auto-reject pending orders older than this (UI flags stale at 2h+).
DEFAULT_EXPIRE_AFTER_HOURS = 24


def expire_stale_pending_orders(
    *,
    branch=None,
    hours: int = DEFAULT_EXPIRE_AFTER_HOURS,
    dry_run: bool = False,
) -> int:
    """
    Move long-unaccepted pending orders to rejected so they leave the New column.
    Returns the number of orders expired (or that would be, when dry_run=True).
    """
    cutoff = timezone.now() - timedelta(hours=max(1, int(hours)))
    qs = Order.objects.filter(
        status=Order.Status.PENDING,
        service_type__in=LIVE_SERVICE_TYPES,
        created_at__lt=cutoff,
    )
    if branch is not None:
        qs = qs.filter(branch=branch)

    orders = list(qs.only('id', 'status'))
    if not orders:
        return 0
    if dry_run:
        return len(orders)

    reason = f'Auto-rejected: unattended in New for over {hours} hours'
    order_ids = [order.id for order in orders]
    with transaction.atomic():
        updated = Order.objects.filter(id__in=order_ids, status=Order.Status.PENDING).update(
            status=Order.Status.REJECTED,
            rejection_reason=reason,
        )
        OrderStatusLog.objects.bulk_create(
            [
                OrderStatusLog(
                    order_id=order_id,
                    old_status=Order.Status.PENDING,
                    new_status=Order.Status.REJECTED,
                    changed_by=None,
                )
                for order_id in order_ids
            ]
        )
    return updated
