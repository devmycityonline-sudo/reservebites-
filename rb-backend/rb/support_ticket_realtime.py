"""WebSocket broadcast helpers for support ticket live chat."""

from __future__ import annotations

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from rb.models import User

logger = logging.getLogger(__name__)


def support_ticket_group_name(ticket_id: int) -> str:
    return f'support_ticket_{ticket_id}'


def build_ticket_message_payload(ticket_id: int, message) -> dict:
    is_staff = message.sender.role != User.Role.CUSTOMER
    return {
        'type': 'ticket.message',
        'ticket_id': ticket_id,
        'message': {
            'id': message.id,
            'sender_name': message.sender.full_name,
            'sender_role': message.sender.role,
            'is_staff': is_staff,
            'message': message.message,
            'created_at': message.created_at.isoformat() if message.created_at else None,
        },
    }


def build_ticket_status_payload(ticket) -> dict:
    return {
        'type': 'ticket.status_update',
        'ticket_id': ticket.id,
        'status': ticket.status,
        'updated_at': ticket.updated_at.isoformat() if ticket.updated_at else None,
    }


def _group_send(ticket_id: int, message: dict) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(support_ticket_group_name(ticket_id), message)
    except Exception:
        logger.exception('Failed to broadcast support ticket event for ticket %s', ticket_id)


def broadcast_support_ticket_message(ticket_id: int, message) -> None:
    payload = build_ticket_message_payload(ticket_id, message)
    _group_send(ticket_id, {'type': 'ticket.message', 'payload': payload})


def broadcast_support_ticket_status(ticket) -> None:
    payload = build_ticket_status_payload(ticket)
    _group_send(ticket.id, {'type': 'ticket.status_update', 'payload': payload})
