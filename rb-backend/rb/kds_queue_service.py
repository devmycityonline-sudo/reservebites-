"""KDS queue ticket ageing and unified bump actions."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.db import transaction
from django.utils import timezone

from rb.order_models import KitchenPrepBatch, Order, OrderItem

KDS_AGEING_GRACE_MINUTES = 5

ACCEPTED_STATUSES = frozenset(
    {
        Order.Status.ACCEPTED,
        Order.Status.CONFIRMED,
    }
)

BUMPABLE_STATUSES = frozenset(
    {
        Order.Status.ACCEPTED,
        Order.Status.CONFIRMED,
        Order.Status.PREPARING,
    }
)

READY_ORDER_STATUSES = frozenset(
    {
        Order.Status.READY,
        Order.Status.READY_FOR_PICKUP,
    }
)


def _kitchen_clock_start_for_order(order: Order):
    """Latest time the ticket entered accept/confirmed/preparing (current kitchen run)."""
    clock_statuses = ACCEPTED_STATUSES | {Order.Status.PREPARING}
    latest = None
    for log in sorted(order.status_logs.all(), key=lambda log: log.changed_at):
        if log.new_status in clock_statuses:
            latest = log.changed_at
    return latest


def _prep_minutes_for_order(order: Order, clock_start) -> int | None:
    if clock_start is None or order.estimated_ready_at is None:
        return None
    delta = order.estimated_ready_at - clock_start
    minutes = int(round(delta.total_seconds() / 60))
    return max(1, minutes)


def compute_kds_ticket_ageing(order: Order, *, now=None) -> dict[str, Any]:
    """Return queue ageing fields for a single order ticket."""
    now = now or timezone.now()

    if order.status == Order.Status.PENDING:
        return {
            'accepted_at': None,
            'prep_minutes': None,
            'elapsed_seconds': None,
            'ageing_tier': 'new',
            'is_overdue': False,
        }

    clock_start = _kitchen_clock_start_for_order(order)
    prep_minutes = _prep_minutes_for_order(order, clock_start)

    if clock_start is None or prep_minutes is None:
        return {
            'accepted_at': None,
            'prep_minutes': None,
            'elapsed_seconds': None,
            'ageing_tier': 'new',
            'is_overdue': False,
        }

    elapsed_seconds = max(0, int((now - clock_start).total_seconds()))
    prep_seconds = prep_minutes * 60
    grace_seconds = KDS_AGEING_GRACE_MINUTES * 60

    if elapsed_seconds > prep_seconds + grace_seconds:
        ageing_tier = 'critical'
        is_overdue = True
    elif elapsed_seconds > prep_seconds:
        ageing_tier = 'warning'
        is_overdue = True
    else:
        ageing_tier = 'on_track'
        is_overdue = False

    return {
        'accepted_at': clock_start.isoformat(),
        'prep_minutes': prep_minutes,
        'elapsed_seconds': elapsed_seconds,
        'ageing_tier': ageing_tier,
        'is_overdue': is_overdue,
    }


def _ready_status_for_order(order: Order) -> str:
    if order.service_type == Order.ServiceType.DELIVERY:
        return Order.Status.READY
    if order.service_type == Order.ServiceType.DRIVE_THROUGH:
        return Order.Status.READY
    return Order.Status.READY


def _validate_bump_transition(order: Order, new_status: str) -> bool:
    from rb.delivery_order_services import validate_delivery_status_transition
    from rb.takeaway_services import validate_takeaway_status_transition

    if order.service_type == Order.ServiceType.DELIVERY:
        return validate_delivery_status_transition(order.status, new_status)
    return validate_takeaway_status_transition(order.status, new_status)


def _maybe_close_batches_for_order(order: Order) -> None:
    batch_ids = set(
        OrderItem.objects.filter(
            order=order,
            item_status=OrderItem.ItemStatus.ACTIVE,
            prep_batch_id__isnull=False,
        ).values_list('prep_batch_id', flat=True)
    )
    if not batch_ids:
        return

    for batch_id in batch_ids:
        order_ids = (
            OrderItem.objects.filter(
                prep_batch_id=batch_id,
                item_status=OrderItem.ItemStatus.ACTIVE,
            )
            .values_list('order_id', flat=True)
            .distinct()
        )
        orders = list(Order.objects.filter(pk__in=order_ids))
        if not orders:
            continue
        if all(o.status in READY_ORDER_STATUSES for o in orders):
            KitchenPrepBatch.objects.filter(pk=batch_id).exclude(
                status=KitchenPrepBatch.Status.CLOSED,
            ).update(status=KitchenPrepBatch.Status.CLOSED)


@transaction.atomic
def bump_kds_order(*, order: Order, changed_by=None) -> Order:
    """Mark an accepted in-progress ticket ready in one action."""
    from rb.takeaway_services import log_order_status_change, notify_order_ready_to_customer

    if order.status not in BUMPABLE_STATUSES:
        raise ValueError(
            f'Order must be accepted or preparing to bump (current status={order.status}).',
        )

    active_items = list(
        order.items.filter(item_status=OrderItem.ItemStatus.ACTIVE),
    )

    if order.service_type == Order.ServiceType.DINE_IN and active_items:
        OrderItem.objects.filter(pk__in=[item.pk for item in active_items]).update(
            kitchen_status=OrderItem.KitchenStatus.READY,
        )

    if order.status in {Order.Status.ACCEPTED, Order.Status.CONFIRMED}:
        old_status = order.status
        order.status = Order.Status.PREPARING
        order.version += 1
        order.save(update_fields=['status', 'version', 'updated_at'])
        log_order_status_change(order, old_status, Order.Status.PREPARING, changed_by=changed_by)

    new_status = _ready_status_for_order(order)
    if not _validate_bump_transition(order, new_status):
        raise ValueError(
            f"Cannot bump order from '{order.status}' to '{new_status}'.",
        )

    old_status = order.status
    if old_status != new_status:
        order.status = new_status
        order.version += 1
        order.save(update_fields=['status', 'version', 'updated_at'])
        log_order_status_change(order, old_status, new_status, changed_by=changed_by)
        notify_order_ready_to_customer(order)

    _maybe_close_batches_for_order(order)
    return order
