"""Per-user staff WebSocket broadcast helpers (shell-level realtime)."""

from __future__ import annotations

import logging
from typing import Any

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def staff_user_group_name(user_id: int) -> str:
    return f'staff_user_{user_id}'


def notify_staff_user(user_id: int, payload: dict[str, Any]) -> bool:
    """
    Push a JSON payload to all open staff personal sockets for this user.
    Returns True if the channel layer accepted the send (not a delivery guarantee).
    """
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return False
    try:
        async_to_sync(channel_layer.group_send)(
            staff_user_group_name(user_id),
            {
                'type': 'staff.personal_event',
                'payload': payload,
            },
        )
        return True
    except Exception:
        logger.exception('Failed to notify staff user %s', user_id)
        return False
