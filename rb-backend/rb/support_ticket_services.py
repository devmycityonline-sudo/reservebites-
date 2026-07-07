"""Shared support ticket message creation and status transitions."""

from __future__ import annotations

from rb.platform_models import SupportTicket, TicketMessage
from rb.support_ticket_realtime import broadcast_support_ticket_message, broadcast_support_ticket_status


class SupportTicketClosedError(Exception):
    """Raised when a customer tries to message a closed ticket."""


def create_support_ticket_message(
    *,
    ticket: SupportTicket,
    sender,
    message_text: str,
    from_customer: bool = False,
) -> TicketMessage:
    status_changed = False

    if from_customer:
        if ticket.status == SupportTicket.Status.CLOSED:
            raise SupportTicketClosedError()
        if ticket.status == SupportTicket.Status.RESOLVED:
            ticket.status = SupportTicket.Status.IN_PROGRESS
            status_changed = True
    elif ticket.status == SupportTicket.Status.OPEN:
        ticket.status = SupportTicket.Status.IN_PROGRESS
        status_changed = True

    msg = TicketMessage.objects.create(
        ticket=ticket,
        sender=sender,
        message=message_text,
    )

    if status_changed:
        ticket.save(update_fields=['status', 'updated_at'])
        broadcast_support_ticket_status(ticket)
    else:
        ticket.save(update_fields=['updated_at'])

    msg = TicketMessage.objects.select_related('sender').get(pk=msg.pk)
    broadcast_support_ticket_message(ticket.id, msg)
    return msg
