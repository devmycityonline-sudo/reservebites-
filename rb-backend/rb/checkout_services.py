import secrets
from decimal import Decimal

from django.utils import timezone

from rb.checkout_payment_constants import CheckoutOrderType
from rb.order_models import CustomerCheckoutPaymentSession

CHECKOUT_PAYMENT_TTL_MINUTES = 15


def generate_checkout_payment_reference(order_type: str = CheckoutOrderType.DELIVERY_DINE_IN) -> str:
    prefix = {
        CheckoutOrderType.DELIVERY_DINE_IN: 'APP',
        CheckoutOrderType.TAKEAWAY: 'TKW',
        CheckoutOrderType.DRIVE_THROUGH: 'DRV',
        CheckoutOrderType.POS: 'POS',
    }.get(order_type, 'APP')
    return f'{prefix}-{secrets.token_hex(4).upper()}'


def expire_stale_checkout_sessions(user=None):
    qs = CustomerCheckoutPaymentSession.objects.filter(
        status=CustomerCheckoutPaymentSession.Status.PENDING,
        expires_at__lt=timezone.now(),
    )
    if user is not None:
        qs = qs.filter(user=user)
    qs.update(status=CustomerCheckoutPaymentSession.Status.EXPIRED)


def create_checkout_payment_session(
    user,
    *,
    amount: Decimal,
    payment_method: str,
    checkout_payload: dict,
    order_type: str = CheckoutOrderType.DELIVERY_DINE_IN,
) -> CustomerCheckoutPaymentSession:
    expire_stale_checkout_sessions(user)
    expires_at = timezone.now() + timezone.timedelta(minutes=CHECKOUT_PAYMENT_TTL_MINUTES)
    for _ in range(20):
        reference = generate_checkout_payment_reference(order_type)
        if not CustomerCheckoutPaymentSession.objects.filter(reference=reference).exists():
            return CustomerCheckoutPaymentSession.objects.create(
                user=user,
                amount=amount,
                payment_method=payment_method,
                order_type=order_type,
                reference=reference,
                checkout_payload=checkout_payload,
                expires_at=expires_at,
            )
    raise ValueError('Could not generate a unique payment reference.')


def get_checkout_session_for_user(user, session_id) -> CustomerCheckoutPaymentSession | None:
    expire_stale_checkout_sessions(user)
    return (
        CustomerCheckoutPaymentSession.objects.filter(id=session_id, user=user)
        .select_related('order')
        .first()
    )


def attach_razorpay_order_to_session(
    session: CustomerCheckoutPaymentSession,
    *,
    razorpay_order_id: str = '',
    payment_link_url: str = '',
    payment_link_id: str = '',
) -> CustomerCheckoutPaymentSession:
    session.razorpay_order_id = razorpay_order_id or ''
    payload = dict(session.checkout_payload or {})
    if payment_link_url:
        payload['payment_link_url'] = payment_link_url
    if payment_link_id:
        payload['payment_link_id'] = payment_link_id
    session.checkout_payload = payload
    session.save(update_fields=['razorpay_order_id', 'checkout_payload'])
    return session

