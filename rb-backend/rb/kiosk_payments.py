import secrets
from decimal import Decimal
from urllib.parse import quote

from django.utils import timezone

from rb.models import Kiosk, KioskPaymentSession

KIOSK_PAYMENT_TTL_MINUTES = 15
KIOSK_ONLINE_THRESHOLD_SECONDS = 120


def generate_payment_reference() -> str:
    token = secrets.token_hex(4).upper()
    return f'KSK-{token}'


def build_upi_uri(*, vpa: str, merchant_name: str, amount: Decimal, reference: str) -> str:
    safe_name = quote((merchant_name or 'ReserveBites')[:50])
    return (
        f'upi://pay?pa={quote(vpa)}'
        f'&pn={safe_name}'
        f'&am={amount:.2f}'
        f'&tr={quote(reference)}'
        f'&cu=INR'
    )


def get_branch_upi_vpa(kiosk: Kiosk) -> str:
    branch = kiosk.branch
    vpa = (branch.kiosk_upi_vpa or '').strip()
    if vpa:
        return vpa
    restaurant = branch.restaurant
    slug = (restaurant.slug or 'reservebites').replace('-', '')
    return f'{slug}@upi'


def create_payment_session(kiosk: Kiosk, *, amount: Decimal, payment_method: str) -> KioskPaymentSession:
    expires_at = timezone.now() + timezone.timedelta(minutes=KIOSK_PAYMENT_TTL_MINUTES)
    for _ in range(20):
        reference = generate_payment_reference()
        if not KioskPaymentSession.objects.filter(reference=reference).exists():
            return KioskPaymentSession.objects.create(
                kiosk=kiosk,
                amount=amount,
                payment_method=payment_method,
                reference=reference,
                expires_at=expires_at,
            )
    raise ValueError('Could not generate a unique payment reference.')


def expire_stale_payment_sessions(kiosk: Kiosk | None = None):
    qs = KioskPaymentSession.objects.filter(
        status=KioskPaymentSession.Status.PENDING,
        expires_at__lt=timezone.now(),
    )
    if kiosk is not None:
        qs = qs.filter(kiosk=kiosk)
    qs.update(status=KioskPaymentSession.Status.EXPIRED)


def get_payment_session_for_kiosk(kiosk: Kiosk, session_id) -> KioskPaymentSession | None:
    expire_stale_payment_sessions(kiosk)
    return (
        KioskPaymentSession.objects.filter(id=session_id, kiosk=kiosk)
        .select_related('kiosk', 'kiosk__branch', 'kiosk__branch__restaurant')
        .first()
    )


def acknowledge_payment_session(session: KioskPaymentSession) -> KioskPaymentSession:
    """Manual acknowledgment is not allowed for online kiosk payments."""
    if session.payment_method in (
        KioskPaymentSession.Method.CARD,
        KioskPaymentSession.Method.UPI,
    ):
        raise ValueError(
            'Online payments must be confirmed by Razorpay. Complete payment in the checkout window.'
        )
    if session.razorpay_order_id:
        raise ValueError(
            'This payment session requires Razorpay confirmation and cannot be acknowledged manually.'
        )
    if session.status == KioskPaymentSession.Status.PAID:
        return session
    if session.status == KioskPaymentSession.Status.EXPIRED:
        raise ValueError('Payment session has expired.')
    if session.status == KioskPaymentSession.Status.FAILED:
        raise ValueError('Payment session is no longer valid.')
    now = timezone.now()
    session.status = KioskPaymentSession.Status.PAID
    session.acknowledged_at = now
    session.paid_at = now
    session.save(update_fields=['status', 'acknowledged_at', 'paid_at'])
    return session


def validate_payment_session_for_order(
    session: KioskPaymentSession,
    *,
    expected_amount: Decimal,
) -> None:
    if session.status != KioskPaymentSession.Status.PAID:
        raise ValueError('Payment has not been confirmed yet.')
    if session.order_id is not None:
        raise ValueError('Payment session has already been used.')
    if session.expires_at < timezone.now():
        raise ValueError('Payment session has expired.')
    if session.amount != expected_amount:
        raise ValueError('Payment amount does not match order total.')
