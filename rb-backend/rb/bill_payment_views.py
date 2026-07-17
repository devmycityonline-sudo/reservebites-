from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.bill_payment_serializers import BillPaymentCreateSerializer, BillPaymentSerializer
from rb.bill_payment_services import get_bill_payment_summary, record_bill_payment, remove_bill_payment
from rb.bill_serializers import BillSerializer
from rb.order_models import Bill, BillPayment
from rb.pos_services import assert_pos_branch_access
from rb.utils import error_response, success_response, validation_error_response


class BillPaymentsView(APIView):
    """GET/POST /api/bills/<pk>/payments/"""

    permission_classes = [IsAuthenticated]

    def _get_bill(self, request, pk):
        bill = get_object_or_404(
            Bill.objects.select_related('order', 'order__branch', 'order__branch__restaurant'),
            pk=pk,
        )
        try:
            assert_pos_branch_access(request.user, bill.order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)
        return bill

    def get(self, request, pk):
        bill = self._get_bill(request, pk)
        payments = (
            BillPayment.objects.filter(bill=bill)
            .select_related('recorded_by')
            .order_by('recorded_at')
        )
        return success_response(
            {
                'payments': BillPaymentSerializer(payments, many=True).data,
                'summary': get_bill_payment_summary(bill),
                'bill': BillSerializer(bill).data,
            }
        )

    def post(self, request, pk):
        serializer = BillPaymentCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        bill = self._get_bill(request, pk)
        try:
            payment, bill, change_due = record_bill_payment(
                bill=bill,
                user=request.user,
                amount=serializer.validated_data['amount'],
                method=serializer.validated_data['method'],
                reference_number=serializer.validated_data.get('reference_number', ''),
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        bill = Bill.objects.select_related('order', 'order__branch').get(pk=bill.pk)
        summary = get_bill_payment_summary(bill)
        return success_response(
            {
                'payment': BillPaymentSerializer(payment).data,
                'bill': BillSerializer(bill).data,
                'summary': summary,
                'change_due': str(change_due),
            },
            message='Payment recorded',
            status=201,
        )


class BillPaymentDetailView(APIView):
    """DELETE /api/bills/<bill_id>/payments/<payment_id>/"""

    permission_classes = [IsAuthenticated]

    def delete(self, request, pk, payment_id):
        bill = get_object_or_404(
            Bill.objects.select_related('order', 'order__branch'),
            pk=pk,
        )
        try:
            assert_pos_branch_access(request.user, bill.order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)

        payment = get_object_or_404(BillPayment, pk=payment_id, bill=bill)
        try:
            bill = remove_bill_payment(payment=payment)
        except ValueError as exc:
            return error_response(str(exc), status=400)

        bill = Bill.objects.select_related('order', 'order__branch').get(pk=bill.pk)
        return success_response(
            {
                'bill': BillSerializer(bill).data,
                'summary': get_bill_payment_summary(bill),
            },
            message='Payment removed',
        )
