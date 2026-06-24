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


def _auth():
    return (
        os.getenv('RAZORPAY_KEY_ID', ''),
        os.getenv('RAZORPAY_KEY_SECRET', ''),
    )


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
    if payload.get('status') == 'paid':
        now = timezone.now()
        session.status = KioskPaymentSession.Status.PAID
        session.paid_at = now
        session.acknowledged_at = now
        session.save(update_fields=['status', 'paid_at', 'acknowledged_at'])
    return session


def verify_razorpay_webhook_signature(body: bytes, signature: str) -> bool:
    secret = os.getenv('RAZORPAY_WEBHOOK_SECRET', '')
    if not secret or not signature:
        return False
    digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature)


def handle_razorpay_webhook_event(event: dict) -> bool:
    event_type = event.get('event', '')
    if event_type != 'payment.captured':
        return False
    payment = event.get('payload', {}).get('payment', {}).get('entity', {})
    order_id = payment.get('order_id')
    payment_id = payment.get('id')
    if not order_id:
        return False
    session = KioskPaymentSession.objects.filter(razorpay_order_id=order_id).first()
    if session is None:
        return False
    now = timezone.now()
    session.status = KioskPaymentSession.Status.PAID
    session.paid_at = now
    session.acknowledged_at = now
    session.razorpay_payment_id = payment_id or ''
    session.save(
        update_fields=['status', 'paid_at', 'acknowledged_at', 'razorpay_payment_id']
    )
    return True
