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
        'status': order.status,
        'old_status': old_status or '',
        'updated_at': _iso(order.updated_at),
        'estimated_ready_at': _iso(order.estimated_ready_at),
        'picked_up_at': _iso(order.picked_up_at),
        'delivered_at': _iso(order.delivered_at),
        'cancelled_at': _iso(order.cancelled_at),
        'assigned_at': _iso(order.assigned_at),
    }


def broadcast_order_status_update(order, *, old_status: str = '') -> None:
    """Push a status update to subscribers of this order's channel group."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    payload = build_order_status_payload(order, old_status=old_status)
    try:
        async_to_sync(channel_layer.group_send)(
            f'order_{order.id}',
            {
                'type': 'order.status_update',
                'payload': payload,
            },
        )
    except Exception:
        logger.exception('Failed to broadcast order status update for order %s', order.id)
