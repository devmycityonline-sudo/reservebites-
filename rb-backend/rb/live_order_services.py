"""Expire unattended pending live-channel orders that sat too long in New."""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from rb.order_models import Order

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
    from rb.takeaway_services import log_order_status_change

    cutoff = timezone.now() - timedelta(hours=max(1, int(hours)))
    qs = Order.objects.filter(
        status=Order.Status.PENDING,
        service_type__in=LIVE_SERVICE_TYPES,
        created_at__lt=cutoff,
    )
    if branch is not None:
        qs = qs.filter(branch=branch)

    order_ids = list(qs.values_list('id', flat=True))
    if not order_ids:
        return 0
    if dry_run:
        return len(order_ids)

    reason = f'Auto-rejected: unattended in New for over {hours} hours'
    updated = 0
    with transaction.atomic():
        for order in (
            Order.objects.select_for_update()
            .filter(id__in=order_ids, status=Order.Status.PENDING)
            .select_related('user', 'branch', 'restaurant')
        ):
            old_status = order.status
            order.status = Order.Status.REJECTED
            order.rejection_reason = reason
            order.save(update_fields=['status', 'rejection_reason', 'updated_at'])
            # Logs status, broadcasts WS, and notifies the customer (same as staff reject).
            log_order_status_change(order, old_status, Order.Status.REJECTED)
            updated += 1
    return updated
