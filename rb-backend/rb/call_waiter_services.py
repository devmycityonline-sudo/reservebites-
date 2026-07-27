"""Call Waiter: resolve targets, cooldown, notifications, and staff WS fan-out."""

from __future__ import annotations

import logging
from typing import Iterable

from django.core.cache import cache
from django.db.models import Q
from django.utils import timezone

from rb.models import Notification, RestaurantStaff, Table
from rb.restaurant_permissions import staff_row_is_floor_manager
from rb.staff_realtime import notify_staff_user

logger = logging.getLogger(__name__)

CALL_WAITER_COOLDOWN_SECONDS = 60


def call_waiter_cache_key(table_id: int) -> str:
    return f'call_waiter:cooldown:{table_id}'


def resolve_public_table_for_token(token) -> Table | None:
    table = (
        Table.objects.select_related(
            'floor',
            'branch',
            'branch__restaurant',
            'branch__restaurant__owner',
            'assigned_waiter__user',
        )
        .filter(qr_token=token, is_active=True)
        .first()
    )
    if table is None:
        return None
    if table.merge_group_id and not table.is_merge_primary:
        primary = (
            Table.objects.select_related(
                'floor',
                'branch',
                'branch__restaurant',
                'branch__restaurant__owner',
                'assigned_waiter__user',
            )
            .filter(
                merge_group_id=table.merge_group_id,
                is_merge_primary=True,
                is_active=True,
            )
            .first()
        )
        if primary:
            return primary
    return table


def cooldown_remaining_seconds(table_id: int) -> int:
    expires_at = cache.get(call_waiter_cache_key(table_id))
    if not expires_at:
        return 0
    remaining = int(expires_at - timezone.now().timestamp())
    return max(0, remaining)


def mark_call_waiter_cooldown(table_id: int) -> None:
    expires_at = timezone.now().timestamp() + CALL_WAITER_COOLDOWN_SECONDS
    cache.set(call_waiter_cache_key(table_id), expires_at, timeout=CALL_WAITER_COOLDOWN_SECONDS)


def iter_floor_manager_staff(restaurant_id: int, branch_id: int) -> Iterable[RestaurantStaff]:
    qs = (
        RestaurantStaff.objects.filter(
            restaurant_id=restaurant_id,
            is_active=True,
        )
        .filter(Q(branch_id=branch_id) | Q(branch__isnull=True))
        .select_related('user')
    )
    for staff in qs:
        if staff_row_is_floor_manager(staff):
            yield staff


def resolve_call_waiter_user_ids(table: Table) -> tuple[set[int], str]:
    """
    Returns (user_ids, reason) where reason is 'assigned' or 'unassigned'.
    Unassigned: floor managers + restaurant owner.
    Assigned: assigned waiter's user only.
    """
    restaurant = table.branch.restaurant
    if table.assigned_waiter_id and table.assigned_waiter and table.assigned_waiter.is_active:
        return {table.assigned_waiter.user_id}, 'assigned'

    user_ids: set[int] = set()
    if restaurant.owner_id:
        user_ids.add(restaurant.owner_id)
    for staff in iter_floor_manager_staff(restaurant.id, table.branch_id):
        if staff.user_id:
            user_ids.add(staff.user_id)
    return user_ids, 'unassigned'


def create_waiter_called_notifications(
    *,
    user_ids: set[int],
    table: Table,
) -> list[Notification]:
    restaurant = table.branch.restaurant
    title = f'Table {table.table_number} needs a waiter'
    message = (
        f'A guest at table {table.table_number} ({restaurant.name}'
        f' · {table.branch.name}) requested assistance.'
    )
    redirect_url = '/restaurant-staff/tables'
    created: list[Notification] = []
    for user_id in user_ids:
        notice = Notification.objects.create(
            user_id=user_id,
            type=Notification.NotificationType.WAITER_CALLED,
            title=title,
            message=message,
            redirect_url=redirect_url,
        )
        created.append(notice)
    return created


def broadcast_waiter_called(
    *,
    user_ids: set[int],
    table: Table,
    notifications: list[Notification],
) -> None:
    restaurant = table.branch.restaurant
    notice_by_user = {n.user_id: n for n in notifications}
    called_at = timezone.now().isoformat()
    for user_id in user_ids:
        notice = notice_by_user.get(user_id)
        payload = {
            'type': 'waiter_called',
            'table_id': table.id,
            'table_number': table.table_number,
            'branch_id': table.branch_id,
            'restaurant_id': restaurant.id,
            'restaurant_name': restaurant.name,
            'branch_name': table.branch.name,
            'notification_id': notice.id if notice else None,
            'called_at': called_at,
        }
        notify_staff_user(user_id, payload)


def call_waiter_for_table(table: Table) -> dict:
    """
    Full call-waiter flow. Caller must enforce cooldown first.
    Returns summary payload for the API response.
    """
    user_ids, target_mode = resolve_call_waiter_user_ids(table)
    if not user_ids:
        logger.warning(
            'Call waiter: no targets for table %s (restaurant %s)',
            table.id,
            table.branch.restaurant_id,
        )
    notifications = create_waiter_called_notifications(user_ids=user_ids, table=table)
    broadcast_waiter_called(user_ids=user_ids, table=table, notifications=notifications)
    mark_call_waiter_cooldown(table.id)
    return {
        'table_id': table.id,
        'table_number': table.table_number,
        'target_mode': target_mode,
        'notified_user_count': len(user_ids),
        'cooldown_seconds': CALL_WAITER_COOLDOWN_SECONDS,
        'notification_ids': [n.id for n in notifications],
    }
