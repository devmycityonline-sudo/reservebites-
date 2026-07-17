from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework import serializers

from rb.checkout_amount_guard import assert_checkout_amount_matches, is_cart_total_changed_error
from rb.checkout_payment_constants import CheckoutOrderType, reject_direct_online_payment
from rb.customer_serializers import OrderSerializer, PlaceOrderSerializer
from rb.drive_through_serializers import DriveThroughOrderCreateSerializer, DriveThroughOrderSerializer
from rb.order_models import Bill, CustomerCheckoutPaymentSession, Order
from rb.pos_services import assert_pos_branch_access
from rb.takeaway_serializers import TakeawayOrderCreateSerializer, TakeawayOrderSerializer


def resolve_order_type(raw: str | None) -> str:
    value = (raw or CheckoutOrderType.DELIVERY_DINE_IN).strip().lower()
    allowed = {
        CheckoutOrderType.DELIVERY_DINE_IN,
        CheckoutOrderType.TAKEAWAY,
        CheckoutOrderType.DRIVE_THROUGH,
        CheckoutOrderType.POS,
    }
    if value not in allowed:
        raise ValueError('Unsupported order type for payment.')
    return value


def _checkout_branch_from_serializer(serializer):
    validated = getattr(serializer, 'validated_data', None) or {}
    branch = validated.get('branch')
    if branch is not None:
        return branch
    cart = validated.get('cart')
    if cart is not None and hasattr(cart, 'branch'):
        return cart.branch
    return None


def _build_paid_order_serializer(session: CustomerCheckoutPaymentSession, request):
    payload = session.checkout_payload or {}
    order_type = session.order_type or CheckoutOrderType.DELIVERY_DINE_IN
    paid_context = {
        'request': request,
        'allow_online_payment': True,
        'payment_status': Order.PaymentStatus.PAID,
    }
    if order_type == CheckoutOrderType.DELIVERY_DINE_IN:
        return PlaceOrderSerializer(
            data=payload,
            context={**paid_context, 'send_notifications': True},
        )
    if order_type == CheckoutOrderType.TAKEAWAY:
        return TakeawayOrderCreateSerializer(data=payload, context=paid_context)
    if order_type == CheckoutOrderType.DRIVE_THROUGH:
        return DriveThroughOrderCreateSerializer(data=payload, context=paid_context)
    raise ValueError('Unsupported order type for payment.')


def compute_expected_checkout_amount(session: CustomerCheckoutPaymentSession, request) -> Decimal:
    serializer = _build_paid_order_serializer(session, request)
    serializer.is_valid(raise_exception=True)
    return serializer.compute_total_amount(serializer.validated_data)


def validate_checkout_session_amount(session: CustomerCheckoutPaymentSession, request) -> None:
    expected = compute_expected_checkout_amount(session, request)
    assert_checkout_amount_matches(expected, session.amount)


def build_initiate_context(request, order_type: str, data: dict) -> tuple[dict, Decimal, str]:
    """Validate checkout payload and return (stored_payload, total_amount, payment_method)."""
    payment_method = (data.get('payment_method') or 'upi').strip().lower()
    if payment_method not in {'upi', 'card'}:
        raise serializers.ValidationError({'payment_method': 'Unsupported online payment method.'})

    if order_type == CheckoutOrderType.DELIVERY_DINE_IN:
        checkout_payload = {
            key: data.get(key)
            for key in (
                'service_type',
                'payment_method',
                'delivery_address_id',
                'delivery_instructions',
                'table_number',
                'number_of_guests',
                'special_instructions',
                'offer_code',
                'loyalty_points_to_redeem',
                'idempotency_key',
            )
            if key in data
        }
        checkout_payload['payment_method'] = payment_method
        serializer = PlaceOrderSerializer(
            data=checkout_payload,
            context={'request': request, 'allow_online_payment': True},
        )
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get('existing_order'):
            raise serializers.ValidationError({'idempotency_key': 'Order already placed with this key.'})
        return checkout_payload, serializer.compute_total_amount(serializer.validated_data), payment_method

    if order_type == CheckoutOrderType.TAKEAWAY:
        checkout_payload = {
            key: data.get(key)
            for key in (
                'branch_id',
                'items',
                'special_instructions',
                'idempotency_key',
                'scheduled_pickup_time',
                'payment_method',
                'offer_code',
            )
            if key in data
        }
        checkout_payload['payment_method'] = payment_method
        serializer = TakeawayOrderCreateSerializer(
            data=checkout_payload,
            context={'request': request, 'allow_online_payment': True},
        )
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get('existing_order'):
            raise serializers.ValidationError({'idempotency_key': 'Order already placed with this key.'})
        return checkout_payload, serializer.compute_total_amount(serializer.validated_data), payment_method

    if order_type == CheckoutOrderType.DRIVE_THROUGH:
        checkout_payload = {
            key: data.get(key)
            for key in (
                'branch_id',
                'items',
                'idempotency_key',
                'pickup_slot',
                'pickup_minutes',
                'vehicle_type',
                'vehicle_number',
                'vehicle_color',
                'vehicle_nickname',
                'customer_vehicle_id',
                'save_to_profile',
                'payment_method',
                'special_instructions',
                'offer_code',
            )
            if key in data
        }
        checkout_payload['payment_method'] = payment_method
        serializer = DriveThroughOrderCreateSerializer(
            data=checkout_payload,
            context={'request': request, 'allow_online_payment': True},
        )
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get('existing_order'):
            raise serializers.ValidationError({'idempotency_key': 'Order already placed with this key.'})
        return checkout_payload, serializer.compute_total_amount(serializer.validated_data), payment_method

    if order_type == CheckoutOrderType.POS:
        bill_id = data.get('bill_id')
        if not bill_id:
            raise serializers.ValidationError({'bill_id': 'Required for POS payments.'})
        bill = get_object_or_404(
            Bill.objects.select_related('order', 'order__branch', 'order__branch__restaurant'),
            pk=bill_id,
        )
        if bill.status in {Bill.Status.VOIDED, Bill.Status.CANCELLED}:
            raise serializers.ValidationError({'bill_id': 'This bill is no longer active.'})
        try:
            assert_pos_branch_access(request.user, bill.order.branch, request=request)
        except PermissionError as exc:
            raise serializers.ValidationError({'bill_id': str(exc)}) from exc
        from rb.bill_payment_services import _bill_balance_due

        balance_due = _bill_balance_due(bill)
        if balance_due <= 0:
            raise serializers.ValidationError({'bill_id': 'This bill is already paid.'})
        requested_amount = data.get('amount')
        if requested_amount is not None:
            amount = Decimal(str(requested_amount))
            if amount <= 0 or amount > balance_due:
                raise serializers.ValidationError({'amount': 'Invalid payment amount.'})
        else:
            amount = balance_due
        checkout_payload = {
            'bill_id': bill.id,
            'order_id': bill.order_id,
            'branch_id': bill.order.branch_id,
            'payment_method': payment_method,
            'amount': str(amount),
        }
        return checkout_payload, amount, payment_method

    raise ValueError('Unsupported order type for payment.')


def place_order_from_paid_session(
    session: CustomerCheckoutPaymentSession,
    request,
    *,
    razorpay_payment_id: str = '',
):
    order_type = session.order_type or CheckoutOrderType.DELIVERY_DINE_IN

    if order_type in (
        CheckoutOrderType.DELIVERY_DINE_IN,
        CheckoutOrderType.TAKEAWAY,
        CheckoutOrderType.DRIVE_THROUGH,
    ):
        validate_checkout_session_amount(session, request)
        serializer = _build_paid_order_serializer(session, request)
        serializer.is_valid(raise_exception=True)
        branch = _checkout_branch_from_serializer(serializer)
        if branch is not None:
            from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

            validate_branch_live_ops_for_customer_order(branch)
        if order_type == CheckoutOrderType.DELIVERY_DINE_IN:
            return serializer.save(), OrderSerializer
        if order_type == CheckoutOrderType.TAKEAWAY:
            return serializer.save(), TakeawayOrderSerializer
        return serializer.save(), DriveThroughOrderSerializer

    if order_type == CheckoutOrderType.POS:
        from django.db import transaction

        from rb.bill_payment_services import record_bill_payment

        if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
            order = (
                Order.objects.filter(pk=session.order_id)
                .select_related('user', 'restaurant', 'branch')
                .prefetch_related('items')
                .first()
            )
            return order, TakeawayOrderSerializer

        payload = session.checkout_payload or {}
        bill = get_object_or_404(Bill.objects.select_related('order'), pk=payload['bill_id'])
        amount = Decimal(payload.get('amount') or session.amount)
        with transaction.atomic():
            session = CustomerCheckoutPaymentSession.objects.select_for_update().get(pk=session.pk)
            if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
                return session.order, TakeawayOrderSerializer
            _, bill, _ = record_bill_payment(
                bill=bill,
                user=request.user,
                amount=amount,
                method='upi',
                reference_number=razorpay_payment_id or session.razorpay_payment_id or '',
            )
            session.status = CustomerCheckoutPaymentSession.Status.PAID
            session.order = bill.order
            session.razorpay_payment_id = razorpay_payment_id or session.razorpay_payment_id
            session.save(update_fields=['status', 'order', 'razorpay_payment_id'])
        order = (
            Order.objects.filter(pk=bill.order_id)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .first()
        )
        return order, TakeawayOrderSerializer

    raise ValueError('Unsupported order type for payment.')


def finalize_pos_session_if_paid(session: CustomerCheckoutPaymentSession, request):
    """Poll Razorpay and record POS bill payment when captured."""
    from rb.kiosk_razorpay import sync_checkout_payment_session_status

    try:
        session, payment_id = sync_checkout_payment_session_status(session)
    except (ConnectionError, OSError):
        return None, session
    if session.status != CustomerCheckoutPaymentSession.Status.PAID:
        return None, session
    fulfilled, session = fulfill_customer_checkout_payment_session(
        session,
        request,
        razorpay_payment_id=payment_id or '',
    )
    if not fulfilled or not session.order_id:
        return None, session
    return TakeawayOrderSerializer(session.order).data, session


def build_checkout_request_for_user(user):
    """Minimal DRF request for server-side checkout fulfillment (webhook / recovery)."""
    from django.test import RequestFactory
    from rest_framework.request import Request

    django_request = RequestFactory().post('/api/internal/checkout-fulfillment/')
    django_request.user = user
    request = Request(django_request)
    request._user = user
    return request


def fulfill_customer_checkout_payment_session(
    session: CustomerCheckoutPaymentSession,
    request,
    *,
    razorpay_payment_id: str = '',
    allow_pending: bool = False,
) -> tuple[bool, CustomerCheckoutPaymentSession]:
    """
    Idempotently mark paid (optional) and place the order for a checkout session.
    Safe to call from verify, status poll, and Razorpay webhooks.
    """
    from django.db import transaction
    from django.utils import timezone

    with transaction.atomic():
        session = CustomerCheckoutPaymentSession.objects.select_for_update().get(pk=session.pk)

        if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
            return True, session

        if session.status == CustomerCheckoutPaymentSession.Status.PENDING and allow_pending:
            session.status = CustomerCheckoutPaymentSession.Status.PAID
            if razorpay_payment_id:
                session.razorpay_payment_id = razorpay_payment_id
            session.paid_at = timezone.now()
            session.save(update_fields=['status', 'razorpay_payment_id', 'paid_at'])
        elif session.status != CustomerCheckoutPaymentSession.Status.PAID:
            return False, session

        if session.order_id:
            return True, session

        try:
            order, _serializer_cls = place_order_from_paid_session(
                session,
                request,
                razorpay_payment_id=razorpay_payment_id or session.razorpay_payment_id,
            )
        except serializers.ValidationError as exc:
            if is_cart_total_changed_error(exc):
                session.status = CustomerCheckoutPaymentSession.Status.FAILED
                session.save(update_fields=['status'])
            raise
        session.order = order
        if razorpay_payment_id:
            session.razorpay_payment_id = razorpay_payment_id
        session.save(update_fields=['order', 'razorpay_payment_id'])
        return True, session
