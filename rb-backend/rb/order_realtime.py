"""WebSocket broadcast helpers for order status updates."""

from __future__ import annotations

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def build_order_status_payload(order, *, old_status: str = '') -> dict:
    """Serializable payload for order status WebSocket clients."""

    def _iso(value):
        return value.isoformat() if value else None

    return {
        'type': 'order.status_update',
        'order_id': order.id,
        'order_number': order.order_number,
        'branch_id': order.branch_id,
        'service_type': order.service_type,
        'status': order.status,
        'old_status': old_status or '',
        'updated_at': _iso(order.updated_at),
        'estimated_ready_at': _iso(order.estimated_ready_at),
        'picked_up_at': _iso(order.picked_up_at),
        'delivered_at': _iso(order.delivered_at),
        'cancelled_at': _iso(order.cancelled_at),
        'cancelled_reason': getattr(order, 'cancelled_reason', None) or '',
        'rejection_reason': getattr(order, 'rejection_reason', None) or '',
        'assigned_at': _iso(order.assigned_at),
    }


def _order_status_groups(order) -> list[str]:
    groups = [f'order_{order.id}']
    if order.branch_id:
        groups.append(f'branch_{order.branch_id}')
    return groups


def broadcast_order_status_update(order, *, old_status: str = '') -> None:
    """Push a status update to order and branch channel groups."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    payload = build_order_status_payload(order, old_status=old_status)
    message = {
        'type': 'order.status_update',
        'payload': payload,
    }
    try:
        for group_name in _order_status_groups(order):
            async_to_sync(channel_layer.group_send)(group_name, message)
    except Exception:
        logger.exception('Failed to broadcast order status update for order %s', order.id)
