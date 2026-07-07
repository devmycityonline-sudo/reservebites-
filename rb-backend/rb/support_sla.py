"""Support ticket response-time SLA helpers."""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone

from rb.platform_models import SupportTicket

SLA_HOURS_BY_PRIORITY = {
    SupportTicket.Priority.HIGH: 4,
    SupportTicket.Priority.MEDIUM: 24,
    SupportTicket.Priority.LOW: 72,
}

PRIORITY_BY_CATEGORY = {
    SupportTicket.Category.NOT_RECEIVED: SupportTicket.Priority.HIGH,
    SupportTicket.Category.REFUND: SupportTicket.Priority.HIGH,
    SupportTicket.Category.PAYMENT: SupportTicket.Priority.HIGH,
    SupportTicket.Category.WRONG_MISSING: SupportTicket.Priority.MEDIUM,
    SupportTicket.Category.ITEM_QUALITY: SupportTicket.Priority.MEDIUM,
    SupportTicket.Category.OTHER: SupportTicket.Priority.LOW,
}


def priority_for_category(category: str) -> str:
    return PRIORITY_BY_CATEGORY.get(category, SupportTicket.Priority.MEDIUM)


def due_at_for_priority(priority: str, *, anchor=None):
    anchor = anchor or timezone.now()
    hours = SLA_HOURS_BY_PRIORITY.get(priority, SLA_HOURS_BY_PRIORITY[SupportTicket.Priority.MEDIUM])
    return anchor + timedelta(hours=hours)


def ticket_is_overdue(ticket: SupportTicket) -> bool:
    if not ticket.due_at:
        return False
    if ticket.status in (SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED):
        return False
    return timezone.now() > ticket.due_at
