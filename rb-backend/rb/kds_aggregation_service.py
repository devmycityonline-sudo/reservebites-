"""Branch-wide KDS item aggregation and prep batch management."""

from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from datetime import datetime, time, timezone as dt_timezone
from typing import Any
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from rb.order_models import KitchenPrepBatch, Order, OrderItem

AGGREGATE_ORDER_STATUSES = {
    Order.Status.ACCEPTED,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
}

KDS_AGGREGATE_SERVICE_TYPES = {
    Order.ServiceType.DINE_IN,
    Order.ServiceType.DELIVERY,
    Order.ServiceType.TAKEAWAY,
    Order.ServiceType.DRIVE_THROUGH,
}

ACTIVE_BATCH_STATUSES = {
    KitchenPrepBatch.Status.OPEN,
    KitchenPrepBatch.Status.PREPARING,
    KitchenPrepBatch.Status.READY,
}


def get_branch_timezone() -> ZoneInfo:
    tz_name = getattr(settings, 'BRANCH_KDS_TIMEZONE', 'Asia/Kolkata')
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return ZoneInfo('UTC')


def get_branch_day_start(*, branch_id: int, at: datetime | None = None) -> datetime:
    """Start of the current calendar day in the branch KDS timezone (UTC-aware)."""
    tz = get_branch_timezone()
    now = at or timezone.now()
    local_now = now.astimezone(tz)
    local_midnight = datetime.combine(local_now.date(), time.min, tzinfo=tz)
    return local_midnight.astimezone(dt_timezone.utc)


def normalize_special_instructions(value: str) -> str:
    return (value or '').strip().lower()


def hash_addons_snapshot(addons_snapshot) -> str:
    if not addons_snapshot:
        payload = []
    elif isinstance(addons_snapshot, list):
        normalized = []
        for entry in addons_snapshot:
            if isinstance(entry, dict):
                normalized.append(
                    {
                        'id': entry.get('id'),
                        'name': (entry.get('name') or '').strip().lower(),
                        'price': str(entry.get('price', '')),
                    }
                )
            else:
                normalized.append(str(entry))
        payload = sorted(normalized, key=lambda x: json.dumps(x, sort_keys=True))
    else:
        payload = addons_snapshot
    raw = json.dumps(payload, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()


def _item_grouping_key(item: OrderItem) -> tuple:
    if item.components_snapshot:
        return (
            item.menu_item_id,
            None,
            hash_addons_snapshot(item.components_snapshot),
            normalize_special_instructions(item.special_instructions),
        )
    return (
        item.menu_item_id,
        item.variant_id,
        hash_addons_snapshot(item.addons_snapshot),
        normalize_special_instructions(item.special_instructions),
    )


def _eligible_items_qs(*, branch_id: int):
    day_start = get_branch_day_start(branch_id=branch_id)
    standard_orders = Q(order__status__in=AGGREGATE_ORDER_STATUSES)
    ready_with_pending = Q(
        order__status__in={Order.Status.READY, Order.Status.READY_FOR_PICKUP},
        kitchen_status=OrderItem.KitchenStatus.PENDING,
    )
    return (
        OrderItem.objects.filter(
            order__branch_id=branch_id,
            order__service_type__in=KDS_AGGREGATE_SERVICE_TYPES,
            order__created_at__gte=day_start,
            item_status=OrderItem.ItemStatus.ACTIVE,
        )
        .filter(standard_orders | ready_with_pending)
        .exclude(order__status__in={
            Order.Status.CANCELLED,
            Order.Status.REJECTED,
            Order.Status.COMPLETED,
            Order.Status.DELIVERED,
            Order.Status.PICKED_UP,
        })
        .select_related('order', 'menu_item', 'variant', 'prep_batch')
    )


def _find_or_create_open_batch(
    *,
    branch_id: int,
    menu_item_id: int,
    variant_id: int | None,
    addons_hash: str,
    instructions_normalized: str,
) -> KitchenPrepBatch:
    batch = (
        KitchenPrepBatch.objects.filter(
            branch_id=branch_id,
            menu_item_id=menu_item_id,
            variant_id=variant_id,
            addons_snapshot_hash=addons_hash,
            special_instructions_normalized=instructions_normalized,
            status=KitchenPrepBatch.Status.OPEN,
        )
        .order_by('created_at')
        .first()
    )
    if batch:
        return batch
    return KitchenPrepBatch.objects.create(
        branch_id=branch_id,
        menu_item_id=menu_item_id,
        variant_id=variant_id,
        addons_snapshot_hash=addons_hash,
        special_instructions_normalized=instructions_normalized,
        status=KitchenPrepBatch.Status.OPEN,
    )


@transaction.atomic
def assign_items_to_open_batch(*, branch_id: int, order_id: int | None = None) -> int:
    """
    Assign unbatched eligible items to OPEN batches.
    Never assigns to PREPARING/READY/CLOSED batches.
    """
    qs = _eligible_items_qs(branch_id=branch_id).filter(prep_batch__isnull=True)
    if order_id is not None:
        qs = qs.filter(order_id=order_id)

    assigned = 0
    for item in qs:
        menu_item_id = item.menu_item_id
        if not menu_item_id:
            continue
        addons_hash = hash_addons_snapshot(
            item.components_snapshot if item.components_snapshot else item.addons_snapshot
        )
        instructions = normalize_special_instructions(item.special_instructions)
        batch = _find_or_create_open_batch(
            branch_id=branch_id,
            menu_item_id=menu_item_id,
            variant_id=item.variant_id,
            addons_hash=addons_hash,
            instructions_normalized=instructions,
        )
        OrderItem.objects.filter(pk=item.pk, prep_batch__isnull=True).update(prep_batch=batch)
        assigned += 1
    return assigned


def _serialize_batch_tile(*, batch: KitchenPrepBatch, items: list[OrderItem]) -> dict[str, Any]:
    channel_counts: dict[str, int] = defaultdict(int)
    order_ids: set[int] = set()
    item_ids: list[int] = []
    total_qty = 0

    for item in items:
        total_qty += item.quantity
        channel_counts[item.order.service_type] += item.quantity
        order_ids.add(item.order_id)
        item_ids.append(item.id)

    display_name = items[0].menu_item_name if items else ''
    if items and items[0].variant_name:
        display_name = f'{display_name} ({items[0].variant_name})'

    oldest_created = min((item.order.created_at for item in items), default=batch.created_at)

    tile = {
        'batch_id': batch.id,
        'display_name': display_name,
        'menu_item_id': batch.menu_item_id,
        'variant_id': batch.variant_id,
        'quantity': total_qty,
        'channel_breakdown': dict(channel_counts),
        'order_ids': sorted(order_ids),
        'item_ids': item_ids,
        'status': batch.status,
        'started_at': batch.started_at.isoformat() if batch.started_at else None,
        'oldest_item_at': oldest_created.isoformat() if oldest_created else None,
        'special_instructions': items[0].special_instructions if items else '',
    }
    if items and items[0].components_snapshot:
        from menu.combo_services import format_components_snapshot_sub_lines

        tile['is_combo'] = True
        tile['component_sub_lines'] = format_components_snapshot_sub_lines(items[0].components_snapshot)
    return tile


def get_active_aggregate_groups(*, branch_id: int) -> list[dict[str, Any]]:
    """Return aggregate tiles for active batches, sorted oldest-first."""
    eligible = list(_eligible_items_qs(branch_id=branch_id))
    items_by_batch: dict[int, list[OrderItem]] = defaultdict(list)
    for item in eligible:
        if item.prep_batch_id:
            items_by_batch[item.prep_batch_id].append(item)

    if not items_by_batch:
        return []

    batches = (
        KitchenPrepBatch.objects.filter(
            pk__in=items_by_batch.keys(),
            branch_id=branch_id,
            status__in=ACTIVE_BATCH_STATUSES,
        )
        .select_related('menu_item', 'variant')
        .order_by('created_at')
    )

    tiles: list[dict[str, Any]] = []
    for batch in batches:
        batch_items = items_by_batch.get(batch.id, [])
        if not batch_items:
            continue
        tiles.append(_serialize_batch_tile(batch=batch, items=batch_items))

    tiles.sort(key=lambda t: t.get('oldest_item_at') or '')
    return tiles


def _orders_with_pending_in_batch(batch: KitchenPrepBatch) -> list[Order]:
    return list(
        Order.objects.filter(
            items__prep_batch=batch,
            items__item_status=OrderItem.ItemStatus.ACTIVE,
            status=Order.Status.PENDING,
        )
        .distinct()
    )


def _ready_status_for_order(order: Order) -> str:
    if order.service_type == Order.ServiceType.DELIVERY:
        return Order.Status.READY
    if order.service_type == Order.ServiceType.DRIVE_THROUGH:
        return Order.Status.READY
    return Order.Status.READY


def _order_all_items_ready(order: Order) -> bool:
    active_items = order.items.filter(item_status=OrderItem.ItemStatus.ACTIVE)
    if not active_items.exists():
        return False
    return not active_items.exclude(
        kitchen_status__in=[OrderItem.KitchenStatus.READY, OrderItem.KitchenStatus.SERVED],
    ).exists()


@transaction.atomic
def start_prep_batch(*, batch: KitchenPrepBatch, changed_by=None) -> KitchenPrepBatch:
    from rb.takeaway_services import log_order_status_change, validate_takeaway_status_transition
    from rb.delivery_order_services import validate_delivery_status_transition

    if batch.status != KitchenPrepBatch.Status.OPEN:
        raise ValueError(f'Batch is not open (status={batch.status}).')

    pending_orders = _orders_with_pending_in_batch(batch)
    if pending_orders:
        numbers = [o.order_number for o in pending_orders]
        raise ValueError(
            f'The following orders must be accepted individually before starting prep: {", ".join(numbers)}'
        )

    now = timezone.now()
    batch.status = KitchenPrepBatch.Status.PREPARING
    batch.started_at = now
    batch.save(update_fields=['status', 'started_at'])

    items = list(
        OrderItem.objects.filter(
            prep_batch=batch,
            item_status=OrderItem.ItemStatus.ACTIVE,
        ).select_related('order')
    )
    OrderItem.objects.filter(pk__in=[i.pk for i in items]).update(
        kitchen_status=OrderItem.KitchenStatus.PREPARING,
    )

    touched_orders: dict[int, Order] = {}
    for item in items:
        order = item.order
        if order.id in touched_orders:
            continue
        if order.status in {Order.Status.CANCELLED, Order.Status.REJECTED}:
            continue
        if order.status == Order.Status.PREPARING:
            touched_orders[order.id] = order
            continue
        if order.status in {Order.Status.ACCEPTED, Order.Status.CONFIRMED}:
            old_status = order.status
            new_status = Order.Status.PREPARING
            if order.service_type == Order.ServiceType.DELIVERY:
                valid = validate_delivery_status_transition(old_status, new_status)
            else:
                valid = validate_takeaway_status_transition(old_status, new_status)
            if valid:
                order.status = new_status
                order.version += 1
                order.save(update_fields=['status', 'version', 'updated_at'])
                log_order_status_change(order, old_status, new_status, changed_by=changed_by)
            touched_orders[order.id] = order

    return batch


@transaction.atomic
def mark_ready_batch(*, batch: KitchenPrepBatch, changed_by=None) -> KitchenPrepBatch:
    from rb.takeaway_services import log_order_status_change, notify_order_ready_to_customer
    from rb.delivery_order_services import validate_delivery_status_transition
    from rb.takeaway_services import validate_takeaway_status_transition

    if batch.status != KitchenPrepBatch.Status.PREPARING:
        raise ValueError(f'Batch must be preparing to mark ready (status={batch.status}).')

    batch.status = KitchenPrepBatch.Status.READY
    batch.save(update_fields=['status'])

    items = list(
        OrderItem.objects.filter(
            prep_batch=batch,
            item_status=OrderItem.ItemStatus.ACTIVE,
        ).select_related('order')
    )
    OrderItem.objects.filter(pk__in=[i.pk for i in items]).update(
        kitchen_status=OrderItem.KitchenStatus.READY,
    )

    order_ids = {item.order_id for item in items}
    orders = Order.objects.filter(pk__in=order_ids).prefetch_related('items')

    for order in orders:
        if not _order_all_items_ready(order):
            continue
        old_status = order.status
        new_status = _ready_status_for_order(order)
        if order.service_type == Order.ServiceType.DELIVERY:
            valid = validate_delivery_status_transition(old_status, new_status)
        else:
            valid = validate_takeaway_status_transition(old_status, new_status)
        if not valid or old_status == new_status:
            continue
        order.status = new_status
        order.version += 1
        order.save(update_fields=['status', 'version', 'updated_at'])
        log_order_status_change(order, old_status, new_status, changed_by=changed_by)
        notify_order_ready_to_customer(order)

    batch.status = KitchenPrepBatch.Status.CLOSED
    batch.save(update_fields=['status'])

    return batch


def on_order_became_eligible_for_aggregation(order: Order) -> None:
    """Call after order transitions to accepted/confirmed."""
    if order.service_type not in KDS_AGGREGATE_SERVICE_TYPES:
        return
    if order.status not in AGGREGATE_ORDER_STATUSES:
        return
    assign_items_to_open_batch(branch_id=order.branch_id, order_id=order.id)


def on_order_removed_from_aggregation(order: Order) -> None:
    """Call after cancel/reject — items auto-excluded from counts via query filters."""
    return
