"""WebSocket broadcast helpers for branch KDS / live-order boards."""

from __future__ import annotations

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def branch_kds_group_name(*, restaurant_id: int, branch_id: int) -> str:
    return f'branch_kds_{restaurant_id}_{branch_id}'


def build_kds_branch_payload(
    *,
    event: str,
    restaurant_id: int,
    branch_id: int,
    aggregates: list | None = None,
    order_id: int | None = None,
    menu_item: dict | None = None,
    amend_number: int | None = None,
) -> dict:
    payload = {
        'type': 'kds.branch_update',
        'event': event,
        'restaurant_id': restaurant_id,
        'branch_id': branch_id,
        'order_id': order_id,
        'aggregates': aggregates,
        'menu_item': menu_item,
    }
    if amend_number is not None:
        payload['amend_number'] = amend_number
    return payload


def broadcast_kds_branch_update(
    *,
    restaurant_id: int,
    branch_id: int,
    event: str = 'aggregate_updated',
    aggregates: list | None = None,
    order_id: int | None = None,
    menu_item: dict | None = None,
    amend_number: int | None = None,
) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    payload = build_kds_branch_payload(
        event=event,
        restaurant_id=restaurant_id,
        branch_id=branch_id,
        aggregates=aggregates,
        order_id=order_id,
        menu_item=menu_item,
        amend_number=amend_number,
    )
    try:
        async_to_sync(channel_layer.group_send)(
            branch_kds_group_name(restaurant_id=restaurant_id, branch_id=branch_id),
            {
                'type': 'kds.branch_update',
                'payload': payload,
            },
        )
    except Exception:
        logger.exception(
            'Failed to broadcast KDS branch update for restaurant=%s branch=%s',
            restaurant_id,
            branch_id,
        )


def broadcast_kds_aggregates_for_branch(*, restaurant_id: int, branch_id: int, event: str = 'aggregate_updated') -> None:
    from rb.kds_aggregation_service import get_active_aggregate_groups

    aggregates = get_active_aggregate_groups(branch_id=branch_id)
    broadcast_kds_branch_update(
        restaurant_id=restaurant_id,
        branch_id=branch_id,
        event=event,
        aggregates=aggregates,
    )


def broadcast_kds_order_amended(
    *,
    restaurant_id: int,
    branch_id: int,
    order_id: int,
    amend_number: int,
) -> None:
    from rb.kds_aggregation_service import get_active_aggregate_groups

    aggregates = get_active_aggregate_groups(branch_id=branch_id)
    broadcast_kds_branch_update(
        restaurant_id=restaurant_id,
        branch_id=branch_id,
        event='order_amended',
        order_id=order_id,
        amend_number=amend_number,
        aggregates=aggregates,
    )


def broadcast_menu_item_availability_for_branch(
    *,
    restaurant_id: int,
    branch_id: int,
    menu_item: dict,
    event: str,
) -> None:
    broadcast_kds_branch_update(
        restaurant_id=restaurant_id,
        branch_id=branch_id,
        event=event,
        menu_item=menu_item,
    )
