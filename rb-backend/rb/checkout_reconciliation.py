"""Reconcile Razorpay checkout sessions that outlived the browser verify call."""

import logging

from django.db.models import Q
from django.utils import timezone

from rb.checkout_amount_guard import is_cart_total_changed_error
from rb.checkout_payment_handlers import (
    build_checkout_request_for_user,
    fulfill_customer_checkout_payment_session,
)
from rb.checkout_services import expire_stale_checkout_sessions
from rb.kiosk_razorpay import sync_checkout_payment_session_status
from rb.order_models import CustomerCheckoutPaymentSession

logger = logging.getLogger(__name__)


def _stuck_checkout_sessions_qs(*, user=None, session_id=None, min_age_seconds: int = 0):
    expire_stale_checkout_sessions(user)
    qs = CustomerCheckoutPaymentSession.objects.filter(
        razorpay_order_id__gt='',
    ).filter(
        Q(status=CustomerCheckoutPaymentSession.Status.PENDING)
        | Q(
            status=CustomerCheckoutPaymentSession.Status.PAID,
            order_id__isnull=True,
        )
    )
    if user is not None:
        qs = qs.filter(user=user)
    if session_id is not None:
        qs = qs.filter(id=session_id)
    if min_age_seconds > 0:
        cutoff = timezone.now() - timezone.timedelta(seconds=min_age_seconds)
        qs = qs.filter(created_at__lte=cutoff)
    return qs.select_related('user', 'order').order_by('-created_at')


def reconcile_checkout_session(
    session: CustomerCheckoutPaymentSession,
    *,
    request=None,
) -> CustomerCheckoutPaymentSession | None:
    """Sync Razorpay (if needed) and place order for one stuck session."""
    if not session.razorpay_order_id:
        return None
    if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
        return session
    if session.status not in (
        CustomerCheckoutPaymentSession.Status.PENDING,
        CustomerCheckoutPaymentSession.Status.PAID,
    ):
        return None

    if request is None:
        request = build_checkout_request_for_user(session.user)

    payment_id = session.razorpay_payment_id or ''
    if session.status == CustomerCheckoutPaymentSession.Status.PENDING:
        try:
            session, synced_payment_id = sync_checkout_payment_session_status(session)
            payment_id = synced_payment_id or payment_id
        except Exception:
            logger.exception('checkout reconcile sync failed for session %s', session.id)
            return None

    if session.status != CustomerCheckoutPaymentSession.Status.PAID:
        return None

    try:
        fulfilled, session = fulfill_customer_checkout_payment_session(
            session,
            request,
            razorpay_payment_id=payment_id or session.razorpay_payment_id or '',
        )
    except Exception as exc:
        from rest_framework import serializers

        if isinstance(exc, serializers.ValidationError) and is_cart_total_changed_error(exc):
            CustomerCheckoutPaymentSession.objects.filter(pk=session.pk).update(
                status=CustomerCheckoutPaymentSession.Status.FAILED,
            )
        logger.exception('checkout reconcile fulfill failed for session %s', session.id)
        return None
    if fulfilled and session.order_id:
        return session
    return None


def reconcile_checkout_sessions_for_user(
    user,
    *,
    session_id=None,
    limit: int = 5,
    min_age_seconds: int = 0,
) -> list[CustomerCheckoutPaymentSession]:
    reconciled: list[CustomerCheckoutPaymentSession] = []
    request = build_checkout_request_for_user(user)
    qs = _stuck_checkout_sessions_qs(
        user=user,
        session_id=session_id,
        min_age_seconds=min_age_seconds,
    )[:limit]
    for session in qs:
        updated = reconcile_checkout_session(session, request=request)
        if updated is not None:
            reconciled.append(updated)
    return reconciled


def reconcile_stale_checkout_sessions(
    *,
    limit: int = 50,
    min_age_seconds: int = 120,
) -> list[CustomerCheckoutPaymentSession]:
    """Sweep stuck sessions for all users (cron / management command)."""
    reconciled: list[CustomerCheckoutPaymentSession] = []
    qs = _stuck_checkout_sessions_qs(min_age_seconds=min_age_seconds)[:limit]
    for session in qs:
        updated = reconcile_checkout_session(session)
        if updated is not None:
            reconciled.append(updated)
    return reconciled
