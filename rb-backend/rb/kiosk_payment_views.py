from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from rb.kiosk_auth import IsKioskDevice, KioskJWTAuthentication
from rb.kiosk_payments import (
    acknowledge_payment_session,
    build_upi_uri,
    create_payment_session,
    get_branch_upi_vpa,
    get_payment_session_for_kiosk,
)
from rb.kiosk_razorpay import (
    create_razorpay_order,
    handle_razorpay_webhook_event,
    razorpay_configured,
    sync_razorpay_order_status,
    verify_razorpay_webhook_signature,
)
from rb.kiosk_serializers import (
    KioskPaymentAcknowledgeSerializer,
    KioskPaymentInitiateSerializer,
    KioskPaymentSessionSerializer,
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
                'digital_payments_enabled': bool(vpa),
                'razorpay_enabled': razorpay_configured(),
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
        try:
            session = create_payment_session(
                kiosk,
                amount=amount,
                payment_method=payment_method,
            )
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        if razorpay_configured():
            try:
                razorpay_order_id = create_razorpay_order(
                    amount=amount,
                    reference=session.reference,
                )
                if razorpay_order_id:
                    session.razorpay_order_id = razorpay_order_id
                    session.save(update_fields=['razorpay_order_id'])
            except Exception:
                pass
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
