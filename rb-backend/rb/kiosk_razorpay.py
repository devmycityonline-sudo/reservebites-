import hashlib
import hmac
import json
import os
from decimal import Decimal

import requests
from django.utils import timezone

from rb.models import KioskPaymentSession

RAZORPAY_API = 'https://api.razorpay.com/v1'


def razorpay_configured() -> bool:
    return bool(os.getenv('RAZORPAY_KEY_ID') and os.getenv('RAZORPAY_KEY_SECRET'))


def get_razorpay_key_id() -> str:
    return os.getenv('RAZORPAY_KEY_ID', '').strip()


def _auth():
    return (
        os.getenv('RAZORPAY_KEY_ID', ''),
        os.getenv('RAZORPAY_KEY_SECRET', ''),
    )


def webhook_secret_configured() -> bool:
    return bool(os.getenv('RAZORPAY_WEBHOOK_SECRET', '').strip())


def mark_kiosk_session_paid(
    session: KioskPaymentSession,
    *,
    payment_id: str = '',
) -> KioskPaymentSession:
    """Idempotently mark a kiosk session paid after Razorpay confirmation."""
    if session.status == KioskPaymentSession.Status.PAID:
        return session
    now = timezone.now()
    session.status = KioskPaymentSession.Status.PAID
    session.paid_at = now
    session.acknowledged_at = now
    if payment_id:
        session.razorpay_payment_id = payment_id
    session.save(
        update_fields=['status', 'paid_at', 'acknowledged_at', 'razorpay_payment_id']
    )
    return session


def _fetch_razorpay_payment_id(order_id: str) -> str:
    if not razorpay_configured():
        return ''
    response = requests.get(
        f'{RAZORPAY_API}/orders/{order_id}/payments',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return ''
    items = response.json().get('items') or []
    if not items:
        return ''
    return items[0].get('id') or ''


def create_razorpay_order(*, amount: Decimal, reference: str) -> str | None:
    if not razorpay_configured():
        return None
    amount_paise = int(amount * 100)
    response = requests.post(
        f'{RAZORPAY_API}/orders',
        auth=_auth(),
        json={
            'amount': amount_paise,
            'currency': 'INR',
            'receipt': reference[:40],
            'payment_capture': 1,
            'notes': {'kiosk_reference': reference},
        },
        timeout=15,
    )
    response.raise_for_status()
    payload = response.json()
    return payload.get('id')


def sync_razorpay_order_status(session: KioskPaymentSession) -> KioskPaymentSession:
    if not session.razorpay_order_id or session.status == KioskPaymentSession.Status.PAID:
        return session
    if not razorpay_configured():
        return session
    response = requests.get(
        f'{RAZORPAY_API}/orders/{session.razorpay_order_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return session
    payload = response.json()
    if payload.get('status') != 'paid':
        return session
    payment_id = _fetch_razorpay_payment_id(session.razorpay_order_id)
    return mark_kiosk_session_paid(session, payment_id=payment_id)


def verify_razorpay_webhook_signature(body: bytes, signature: str) -> bool:
    """Verify Razorpay webhook HMAC. Fail-closed when secret or signature is missing."""
    import logging

    secret = (os.getenv('RAZORPAY_WEBHOOK_SECRET') or '').strip()
    if not secret:
        logging.getLogger(__name__).warning(
            'Rejecting Razorpay webhook: RAZORPAY_WEBHOOK_SECRET is unset (fail-closed).'
        )
        return False
    if not signature:
        return False
    digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature)


def verify_razorpay_payment_signature(*, order_id: str, payment_id: str, signature: str) -> bool:
    secret = os.getenv('RAZORPAY_KEY_SECRET', '')
    if not secret or not order_id or not payment_id or not signature:
        return False
    body = f'{order_id}|{payment_id}'
    digest = hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature)


def create_razorpay_payment_link(*, amount: Decimal, reference: str, description: str) -> dict | None:
    if not razorpay_configured():
        return None
    amount_paise = int(amount * 100)
    response = requests.post(
        f'{RAZORPAY_API}/payment_links',
        auth=_auth(),
        json={
            'amount': amount_paise,
            'currency': 'INR',
            'accept_partial': False,
            'reference_id': reference[:40],
            'description': (description or 'ReserveBites payment')[:255],
            'notify': {'sms': False, 'email': False},
            # Copied onto payment.entity.notes so webhooks can match POS sessions
            # when Razorpay omits order_id at payment-link create time.
            'notes': {'checkout_reference': reference[:40]},
        },
        timeout=15,
    )
    if response.status_code not in (200, 201):
        return None
    payload = response.json()
    return {
        'payment_link_id': payload.get('id'),
        'short_url': payload.get('short_url') or '',
        'order_id': payload.get('order_id') or '',
    }


def sync_checkout_payment_link_session_status(session) -> tuple[object, str | None]:
    """Poll Razorpay payment-link status for POS QR payments."""
    from rb.order_models import CustomerCheckoutPaymentSession

    if session.status == CustomerCheckoutPaymentSession.Status.PAID:
        return session, session.razorpay_payment_id or None

    payment_link_id = (session.checkout_payload or {}).get('payment_link_id')
    if not payment_link_id or not razorpay_configured():
        return session, None

    response = requests.get(
        f'{RAZORPAY_API}/payment_links/{payment_link_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return session, None

    payload = response.json()
    if payload.get('status') != 'paid':
        return session, None

    payment_id = ''
    payments = payload.get('payments') or []
    if payments:
        first = payments[0]
        if isinstance(first, str):
            payment_id = first
        elif isinstance(first, dict):
            payment_id = first.get('payment_id') or first.get('id') or ''

    order_id = (payload.get('order_id') or '').strip()
    now = timezone.now()
    session.status = CustomerCheckoutPaymentSession.Status.PAID
    session.paid_at = now
    session.razorpay_payment_id = payment_id
    if order_id:
        session.razorpay_order_id = order_id
    session.save(update_fields=['status', 'paid_at', 'razorpay_payment_id', 'razorpay_order_id'])
    return session, payment_id or None


def sync_checkout_payment_session_status(session) -> tuple[object, str | None]:
    """Poll Razorpay for a customer checkout session. Returns (session, payment_id)."""
    from rb.order_models import CustomerCheckoutPaymentSession

    payment_link_id = (session.checkout_payload or {}).get('payment_link_id')
    if payment_link_id:
        return sync_checkout_payment_link_session_status(session)

    if session.status == CustomerCheckoutPaymentSession.Status.PAID:
        return session, session.razorpay_payment_id or None
    if not session.razorpay_order_id or not razorpay_configured():
        return session, None
    response = requests.get(
        f'{RAZORPAY_API}/orders/{session.razorpay_order_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return session, None
    payload = response.json()
    if payload.get('status') != 'paid':
        return session, None
    payments_response = requests.get(
        f'{RAZORPAY_API}/orders/{session.razorpay_order_id}/payments',
        auth=_auth(),
        timeout=15,
    )
    payment_id = ''
    if payments_response.status_code == 200:
        items = payments_response.json().get('items') or []
        if items:
            payment_id = items[0].get('id') or ''
    now = timezone.now()
    session.status = CustomerCheckoutPaymentSession.Status.PAID
    session.paid_at = now
    session.razorpay_payment_id = payment_id
    session.save(update_fields=['status', 'paid_at', 'razorpay_payment_id'])
    return session, payment_id or None


def handle_razorpay_webhook_event(event: dict) -> bool:
    event_type = event.get('event', '')
    if event_type != 'payment.captured':
        return False
    payment = event.get('payload', {}).get('payment', {}).get('entity', {})
    order_id = payment.get('order_id')
    payment_id = payment.get('id')
    notes = payment.get('notes') or {}
    checkout_reference = ''
    if isinstance(notes, dict):
        checkout_reference = (notes.get('checkout_reference') or '').strip()

    session = None
    if order_id:
        session = KioskPaymentSession.objects.filter(razorpay_order_id=order_id).first()
    if session is not None:
        mark_kiosk_session_paid(session, payment_id=payment_id or '')
        return True

    from rb.checkout_payment_handlers import (
        build_checkout_request_for_user,
        fulfill_customer_checkout_payment_session,
    )
    from rb.order_models import CustomerCheckoutPaymentSession

    checkout_session = None
    if order_id:
        checkout_session = (
            CustomerCheckoutPaymentSession.objects.filter(razorpay_order_id=order_id)
            .select_related('user')
            .first()
        )
    # POS payment links often omit order_id at create; match via notes from the link.
    if checkout_session is None and checkout_reference:
        checkout_session = (
            CustomerCheckoutPaymentSession.objects.filter(reference=checkout_reference)
            .select_related('user')
            .first()
        )
        if checkout_session is not None and order_id and not checkout_session.razorpay_order_id:
            checkout_session.razorpay_order_id = order_id
            checkout_session.save(update_fields=['razorpay_order_id'])

    if checkout_session is None:
        return False

    request = build_checkout_request_for_user(checkout_session.user)
    fulfilled, _ = fulfill_customer_checkout_payment_session(
        checkout_session,
        request,
        razorpay_payment_id=payment_id or '',
        allow_pending=True,
    )
    return fulfilled
