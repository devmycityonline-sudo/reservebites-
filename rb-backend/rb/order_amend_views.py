from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_amend_serializers import (
    OrderAmendmentSerializer,
    OrderAmendSerializer,
    CreateSplitBillsSerializer,
    SplitBillPaymentCreateSerializer,
    SplitBillPaymentSerializer,
    SplitBillSerializer,
)
from rb.order_amend_services import amend_pos_order
from rb.order_models import Order, SplitBill, SplitBillPayment
from rb.pos_services import assert_pos_branch_access
from rb.split_bill_services import (
    create_split_bills,
    get_split_bills_summary,
    order_has_stale_splits,
    record_split_bill_payment,
    remove_split_bill_payment,
)
from rb.takeaway_serializers import TakeawayOrderSerializer
from rb.utils import error_response, success_response, validation_error_response


class PosOrderDetailView(APIView):
    """GET /api/orders/<pk>/ — POS order detail with amendments."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant', 'user')
            .prefetch_related('items', 'amendments', 'amendments__amended_by'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)

        data = TakeawayOrderSerializer(order).data
        data['amendments'] = OrderAmendmentSerializer(order.amendments.all(), many=True).data
        data['is_split'] = order.is_split
        data['split_stale_after_amend'] = order_has_stale_splits(order)
        return success_response(data)


class PosOrderAmendView(APIView):
    """POST /api/orders/<pk>/amend/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        serializer = OrderAmendSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)

        try:
            result = amend_pos_order(
                order=order,
                user=request.user,
                add_items=serializer.validated_data.get('add_items') or [],
                remove_items=serializer.validated_data.get('remove_items') or [],
                note=serializer.validated_data.get('note', ''),
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        return success_response(
            {
                'order': TakeawayOrderSerializer(result['order']).data,
                'amendment': OrderAmendmentSerializer(result['amendment']).data,
                'amend_kot_items': result['amend_kot_items'],
                'amend_number': result['amend_number'],
                'bill_voided': result['bill_voided'],
            },
            message='Order amended',
        )


class OrderSplitBillsView(APIView):
    """GET/POST /api/orders/<pk>/split-bills/"""

    permission_classes = [IsAuthenticated]

    def _get_order(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)
        return order

    def get(self, request, pk):
        order = self._get_order(request, pk)
        splits = SplitBill.objects.filter(parent_order=order).exclude(
            status=SplitBill.Status.CANCELLED,
        ).prefetch_related('payments', 'payments__recorded_by')
        return success_response(
            {
                'splits': SplitBillSerializer(splits, many=True).data,
                'summary': get_split_bills_summary(order),
                'is_split': order.is_split,
            }
        )

    def post(self, request, pk):
        serializer = CreateSplitBillsSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        order = self._get_order(request, pk)
        try:
            created = create_split_bills(
                order=order,
                splits=serializer.validated_data['splits'],
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        return success_response(
            {
                'splits': SplitBillSerializer(created, many=True).data,
                'summary': get_split_bills_summary(order),
            },
            message='Bill split created',
            status=201,
        )


class SplitBillPaymentsView(APIView):
    """GET/POST /api/split-bills/<pk>/payments/"""

    permission_classes = [IsAuthenticated]

    def _get_split(self, request, pk):
        split_bill = get_object_or_404(
            SplitBill.objects.select_related('parent_order', 'parent_order__branch'),
            pk=pk,
        )
        try:
            assert_pos_branch_access(request.user, split_bill.parent_order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)
        return split_bill

    def get(self, request, pk):
        split_bill = self._get_split(request, pk)
        payments = SplitBillPayment.objects.filter(split_bill=split_bill).select_related(
            'recorded_by',
        )
        from rb.split_bill_services import _split_amount_paid, _split_balance_due

        total_paid = _split_amount_paid(split_bill)
        return success_response(
            {
                'payments': SplitBillPaymentSerializer(payments, many=True).data,
                'summary': {
                    'total_paid': str(total_paid),
                    'balance_due': str(_split_balance_due(split_bill)),
                    'is_fully_paid': split_bill.status == SplitBill.Status.PAID,
                },
                'split_bill': SplitBillSerializer(split_bill).data,
            }
        )

    def post(self, request, pk):
        serializer = SplitBillPaymentCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        split_bill = self._get_split(request, pk)
        try:
            payment, split_bill, change_due = record_split_bill_payment(
                split_bill=split_bill,
                user=request.user,
                amount=serializer.validated_data['amount'],
                method=serializer.validated_data['method'],
                reference_number=serializer.validated_data.get('reference_number', ''),
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        split_bill = SplitBill.objects.prefetch_related('payments').get(pk=split_bill.pk)
        return success_response(
            {
                'payment': SplitBillPaymentSerializer(payment).data,
                'split_bill': SplitBillSerializer(split_bill).data,
                'change_due': str(change_due),
            },
            message='Payment recorded',
            status=201,
        )


class SplitBillPaymentDetailView(APIView):
    """DELETE /api/split-bills/<pk>/payments/<payment_id>/"""

    permission_classes = [IsAuthenticated]

    def delete(self, request, pk, payment_id):
        split_bill = get_object_or_404(
            SplitBill.objects.select_related('parent_order', 'parent_order__branch'),
            pk=pk,
        )
        try:
            assert_pos_branch_access(request.user, split_bill.parent_order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=403)

        payment = get_object_or_404(SplitBillPayment, pk=payment_id, split_bill=split_bill)
        try:
            split_bill = remove_split_bill_payment(payment=payment)
        except ValueError as exc:
            return error_response(str(exc), status=400)

        split_bill = SplitBill.objects.prefetch_related('payments').get(pk=split_bill.pk)
        return success_response(
            {'split_bill': SplitBillSerializer(split_bill).data},
            message='Payment removed',
        )
