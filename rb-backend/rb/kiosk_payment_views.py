from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from rb.kiosk_auth import IsKioskDevice, KioskJWTAuthentication
from rb.models import KioskPaymentSession
from rb.kiosk_payments import (
    acknowledge_payment_session,
    create_payment_session,
    get_branch_upi_vpa,
    get_payment_session_for_kiosk,
)
from rb.kiosk_razorpay import (
    create_razorpay_order,
    get_razorpay_key_id,
    handle_razorpay_webhook_event,
    mark_kiosk_session_paid,
    razorpay_configured,
    sync_razorpay_order_status,
    verify_razorpay_payment_signature,
    verify_razorpay_webhook_signature,
    webhook_secret_configured,
)
from rb.kiosk_serializers import (
    KioskPaymentAcknowledgeSerializer,
    KioskPaymentInitiateSerializer,
    KioskPaymentSessionSerializer,
    KioskPaymentVerifySerializer,
)
from rb.utils import error_response, success_response, validation_error_response


class KioskPaymentConfigView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def get(self, request):
        kiosk = request.auth
        branch = kiosk.branch
        restaurant = branch.restaurant
        vpa = get_branch_upi_vpa(kiosk)
        return success_response(
            {
                'upi_vpa': vpa,
                'merchant_name': restaurant.name,
                'branch_name': branch.name,
                'digital_payments_enabled': razorpay_configured(),
                'razorpay_enabled': razorpay_configured(),
                'razorpay_key_id': get_razorpay_key_id() if razorpay_configured() else '',
                'webhook_secret_configured': webhook_secret_configured(),
            }
        )


class KioskPaymentInitiateView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request):
        serializer = KioskPaymentInitiateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        kiosk = request.auth
        amount = serializer.validated_data['amount']
        payment_method = serializer.validated_data['payment_method']
        if not razorpay_configured():
            return error_response(
                'Online payments are not configured for this kiosk.',
                status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        try:
            session = create_payment_session(
                kiosk,
                amount=amount,
                payment_method=payment_method,
            )
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        try:
            razorpay_order_id = create_razorpay_order(
                amount=amount,
                reference=session.reference,
            )
            if not razorpay_order_id:
                raise RuntimeError('razorpay order failed')
            session.razorpay_order_id = razorpay_order_id
            session.save(update_fields=['razorpay_order_id'])
        except Exception:
            session.status = KioskPaymentSession.Status.FAILED
            session.save(update_fields=['status'])
            return error_response(
                'Could not start Razorpay payment. Please try cash or ask staff for help.',
                status.HTTP_502_BAD_GATEWAY,
            )
        payload = KioskPaymentSessionSerializer(session).data
        return success_response(payload, status=status.HTTP_201_CREATED)


class KioskPaymentDetailView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def get(self, request, session_id):
        kiosk = request.auth
        session = get_payment_session_for_kiosk(kiosk, session_id)
        if session is None:
            return error_response('Payment session not found.', status.HTTP_404_NOT_FOUND)
        session = sync_razorpay_order_status(session)
        return success_response(KioskPaymentSessionSerializer(session).data)


class KioskPaymentAcknowledgeView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request, session_id):
        serializer = KioskPaymentAcknowledgeSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        kiosk = request.auth
        session = get_payment_session_for_kiosk(kiosk, session_id)
        if session is None:
            return error_response('Payment session not found.', status.HTTP_404_NOT_FOUND)
        try:
            session = acknowledge_payment_session(session)
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        return success_response(
            KioskPaymentSessionSerializer(session).data,
            message='Payment confirmed',
        )


class KioskPaymentVerifyView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request, session_id):
        serializer = KioskPaymentVerifySerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        kiosk = request.auth
        session = get_payment_session_for_kiosk(kiosk, session_id)
        if session is None:
            return error_response('Payment session not found.', status.HTTP_404_NOT_FOUND)

        if session.status == KioskPaymentSession.Status.PAID:
            return success_response(
                KioskPaymentSessionSerializer(session).data,
                message='Payment already confirmed',
            )

        if session.status != KioskPaymentSession.Status.PENDING:
            return error_response('Payment session is no longer valid.', status.HTTP_400_BAD_REQUEST)

        razorpay_order_id = serializer.validated_data['razorpay_order_id']
        razorpay_payment_id = serializer.validated_data['razorpay_payment_id']
        razorpay_signature = serializer.validated_data['razorpay_signature']

        if session.razorpay_order_id != razorpay_order_id:
            return error_response('Payment order mismatch.', status.HTTP_400_BAD_REQUEST)

        if not verify_razorpay_payment_signature(
            order_id=razorpay_order_id,
            payment_id=razorpay_payment_id,
            signature=razorpay_signature,
        ):
            session.status = KioskPaymentSession.Status.FAILED
            session.save(update_fields=['status'])
            return error_response('Payment verification failed.', status.HTTP_400_BAD_REQUEST)

        session = mark_kiosk_session_paid(session, payment_id=razorpay_payment_id)
        return success_response(
            KioskPaymentSessionSerializer(session).data,
            message='Payment verified',
        )


class RazorpayWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        signature = request.headers.get('X-Razorpay-Signature', '')
        body = request.body
        if not verify_razorpay_webhook_signature(body, signature):
            return error_response('Invalid webhook signature.', status.HTTP_400_BAD_REQUEST)
        try:
            import json

            event = json.loads(body.decode('utf-8'))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return error_response('Invalid webhook payload.', status.HTTP_400_BAD_REQUEST)
        handled = handle_razorpay_webhook_event(event)
        return success_response({'handled': handled})
