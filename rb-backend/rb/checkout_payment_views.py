from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.checkout_amount_guard import is_cart_total_changed_error
from rb.checkout_payment_constants import CheckoutOrderType
from rb.checkout_payment_handlers import (
    build_initiate_context,
    finalize_pos_session_if_paid,
    fulfill_customer_checkout_payment_session,
    resolve_order_type,
)
from rb.checkout_services import (
    attach_razorpay_order_to_session,
    create_checkout_payment_session,
    get_checkout_session_for_user,
)
from rb.customer_serializers import OrderSerializer
from rb.drive_through_serializers import DriveThroughOrderSerializer
from rb.kiosk_razorpay import (
    create_razorpay_order,
    create_razorpay_payment_link,
    get_razorpay_key_id,
    razorpay_configured,
    sync_checkout_payment_session_status,
    verify_razorpay_payment_signature,
)
from rb.checkout_reconciliation import (
    reconcile_checkout_session,
    reconcile_checkout_sessions_for_user,
)
from rb.order_models import CustomerCheckoutPaymentSession
from rb.takeaway_serializers import TakeawayOrderSerializer


def _serializer_for_order_type(order_type: str):
    return {
        CheckoutOrderType.DELIVERY_DINE_IN: OrderSerializer,
        CheckoutOrderType.TAKEAWAY: TakeawayOrderSerializer,
        CheckoutOrderType.DRIVE_THROUGH: DriveThroughOrderSerializer,
        CheckoutOrderType.POS: TakeawayOrderSerializer,
    }.get(order_type, OrderSerializer)


class CheckoutPaymentConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({
            'razorpay_enabled': razorpay_configured(),
            'razorpay_key_id': get_razorpay_key_id() if razorpay_configured() else '',
        })


def _session_response(session, *, total_amount: Decimal, payment_method: str):
    payload = {
        'session_id': str(session.id),
        'reference': session.reference,
        'order_type': session.order_type,
        'razorpay_order_id': session.razorpay_order_id,
        'razorpay_key_id': get_razorpay_key_id(),
        'amount': str(total_amount),
        'amount_paise': int(total_amount * 100),
        'currency': 'INR',
        'payment_method': payment_method,
        'status': session.status,
    }
    link_url = (session.checkout_payload or {}).get('payment_link_url')
    if link_url:
        payload['payment_link_url'] = link_url
    return payload


class CheckoutPaymentInitiateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not razorpay_configured():
            return Response(
                {'detail': 'Online payments are not configured. Please use cash payment.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            order_type = resolve_order_type(request.data.get('order_type'))
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            checkout_payload, total_amount, payment_method = build_initiate_context(
                request,
                order_type,
                request.data,
            )
        except serializers.ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)

        if total_amount <= 0:
            return Response({'detail': 'Invalid order total.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            session = create_checkout_payment_session(
                request.user,
                amount=total_amount,
                payment_method=payment_method,
                checkout_payload=checkout_payload,
                order_type=order_type,
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if order_type == CheckoutOrderType.POS:
                link = create_razorpay_payment_link(
                    amount=total_amount,
                    reference=session.reference,
                    description=f'POS bill #{checkout_payload.get("bill_id")}',
                )
                if not link or not link.get('short_url') or not link.get('payment_link_id'):
                    raise RuntimeError('payment link failed')
                attach_razorpay_order_to_session(
                    session,
                    razorpay_order_id=link.get('order_id') or '',
                    payment_link_url=link.get('short_url') or '',
                    payment_link_id=link.get('payment_link_id') or '',
                )
            else:
                razorpay_order_id = create_razorpay_order(
                    amount=total_amount,
                    reference=session.reference,
                )
                if not razorpay_order_id:
                    raise RuntimeError('razorpay order failed')
                attach_razorpay_order_to_session(session, razorpay_order_id=razorpay_order_id)
        except Exception:
            session.status = CustomerCheckoutPaymentSession.Status.FAILED
            session.save(update_fields=['status'])
            return Response(
                {'detail': 'Could not start payment. Please try again or use cash.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        session.refresh_from_db()
        return Response(
            _session_response(session, total_amount=total_amount, payment_method=payment_method),
            status=status.HTTP_201_CREATED,
        )


class CheckoutPaymentVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        session_id = request.data.get('session_id')
        if not session_id:
            return Response({'detail': 'session_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        session = get_checkout_session_for_user(request.user, session_id)
        if session is None:
            return Response({'detail': 'Payment session not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer_cls = _serializer_for_order_type(session.order_type)

        if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
            return Response(serializer_cls(session.order).data)

        if session.order_type == CheckoutOrderType.POS:
            order_data, session = finalize_pos_session_if_paid(session, request)
            if order_data is None:
                return Response({'detail': 'Payment not completed yet.'}, status=status.HTTP_402_PAYMENT_REQUIRED)
            return Response(order_data)

        razorpay_order_id = (request.data.get('razorpay_order_id') or '').strip()
        razorpay_payment_id = (request.data.get('razorpay_payment_id') or '').strip()
        razorpay_signature = (request.data.get('razorpay_signature') or '').strip()
        if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
            return Response({'detail': 'Incomplete payment confirmation payload.'}, status=status.HTTP_400_BAD_REQUEST)

        if session.status != CustomerCheckoutPaymentSession.Status.PENDING:
            return Response({'detail': 'Payment session is no longer valid.'}, status=status.HTTP_400_BAD_REQUEST)

        if session.expires_at < timezone.now():
            session.status = CustomerCheckoutPaymentSession.Status.EXPIRED
            session.save(update_fields=['status'])
            return Response({'detail': 'Payment session has expired.'}, status=status.HTTP_400_BAD_REQUEST)

        if session.razorpay_order_id != razorpay_order_id:
            return Response({'detail': 'Payment order mismatch.'}, status=status.HTTP_400_BAD_REQUEST)

        if not verify_razorpay_payment_signature(
            order_id=razorpay_order_id,
            payment_id=razorpay_payment_id,
            signature=razorpay_signature,
        ):
            session.status = CustomerCheckoutPaymentSession.Status.FAILED
            session.save(update_fields=['status'])
            return Response({'detail': 'Payment verification failed.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                session = CustomerCheckoutPaymentSession.objects.select_for_update().get(pk=session.pk)
                if session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id:
                    return Response(serializer_cls(session.order).data)
                fulfilled, session = fulfill_customer_checkout_payment_session(
                    session,
                    request,
                    razorpay_payment_id=razorpay_payment_id,
                    allow_pending=True,
                )
                if not fulfilled or not session.order_id:
                    return Response(
                        {'detail': 'Payment could not be finalized.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                order = session.order
        except serializers.ValidationError as exc:
            detail = exc.detail
            if isinstance(detail, dict):
                detail = detail.get('detail') or detail.get('cart_total_changed') or detail
            if is_cart_total_changed_error(exc):
                CustomerCheckoutPaymentSession.objects.filter(pk=session_id).update(
                    status=CustomerCheckoutPaymentSession.Status.FAILED,
                )
                return Response(
                    {'detail': str(detail), 'cart_total_changed': True},
                    status=status.HTTP_409_CONFLICT,
                )
            return Response({'detail': str(detail)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(serializer_cls(order).data, status=status.HTTP_201_CREATED)


class CheckoutPaymentStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, session_id):
        session = get_checkout_session_for_user(request.user, session_id)
        if session is None:
            return Response({'detail': 'Payment session not found.'}, status=status.HTTP_404_NOT_FOUND)

        order_data = None
        if session.status == CustomerCheckoutPaymentSession.Status.PENDING:
            if session.order_type == CheckoutOrderType.POS:
                order_data, session = finalize_pos_session_if_paid(session, request)
            else:
                session, _ = sync_checkout_payment_session_status(session)

        if order_data is None and session.order_id:
            order_data = _serializer_for_order_type(session.order_type)(session.order).data

        return Response({
            'status': session.status,
            'paid': bool(order_data) or (
                session.status == CustomerCheckoutPaymentSession.Status.PAID and session.order_id is not None
            ),
            'payment_link_url': (session.checkout_payload or {}).get('payment_link_url', ''),
            'razorpay_order_id': session.razorpay_order_id,
            'amount': str(session.amount),
            'order': order_data,
        })


class CheckoutPaymentReconcileView(APIView):
    """Resume fulfillment for checkout sessions that survived a dropped verify call."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        session_id = (request.data.get('session_id') or '').strip() or None
        reconciled = reconcile_checkout_sessions_for_user(
            request.user,
            session_id=session_id,
            limit=5,
        )
        payload = []
        for session in reconciled:
            order_data = None
            if session.order_id:
                order_data = _serializer_for_order_type(session.order_type)(session.order).data
            payload.append({
                'session_id': str(session.id),
                'reference': session.reference,
                'order': order_data,
            })
        return Response({
            'reconciled': payload,
            'count': len(payload),
        })
