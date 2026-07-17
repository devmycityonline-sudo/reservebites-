from django.shortcuts import get_object_or_404
from decimal import Decimal

from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.bill_serializers import BillSerializer
from rb.bill_services import generate_order_bill
from rb.models import Branch
from rb.order_models import Bill, Order
from rb.pos_services import (
    assert_pos_branch_access,
    build_pos_line_items,
    cancel_pos_order,
    complete_pos_order,
    create_pos_order,
    get_held_pos_orders,
    get_pos_drive_through_queue,
    hold_pos_order,
    recall_pos_order,
    search_pos_drive_through_orders,
    update_pos_drive_through_status,
    update_pos_order_guest_count,
)
from rb.drive_through_serializers import DriveThroughQueueOrderSerializer
from rb.takeaway_serializers import TakeawayOrderItemInputSerializer, TakeawayOrderSerializer
from rb.utils import error_response, success_response, validation_error_response


class PosOrderCreateSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    service_type = serializers.ChoiceField(
        choices=['dine_in', 'takeaway', 'delivery', 'drive_through'],
    )
    items = TakeawayOrderItemInputSerializer(many=True)
    table_id = serializers.IntegerField(required=False, allow_null=True)
    table_number = serializers.CharField(required=False, allow_blank=True, default='')
    guest_count = serializers.IntegerField(required=False, min_value=1, default=1)
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(max_length=64)
    payment_method = serializers.ChoiceField(
        choices=['cash', 'card', 'upi', 'online'],
        default='cash',
        required=False,
    )
    customer_name = serializers.CharField(required=False, allow_blank=True, default='')
    customer_phone = serializers.CharField(required=False, allow_blank=True, default='')
    delivery_address_text = serializers.CharField(required=False, allow_blank=True, default='')
    delivery_city = serializers.CharField(required=False, allow_blank=True, default='')
    delivery_area = serializers.CharField(required=False, allow_blank=True, default='')
    delivery_latitude = serializers.DecimalField(
        max_digits=10, decimal_places=7, required=False, allow_null=True
    )
    delivery_longitude = serializers.DecimalField(
        max_digits=10, decimal_places=7, required=False, allow_null=True
    )
    vehicle_number = serializers.CharField(required=False, allow_blank=True, default='')
    vehicle_type = serializers.CharField(required=False, allow_blank=True, default='sedan')
    vehicle_color = serializers.CharField(required=False, allow_blank=True, default='')
    pickup_slot = serializers.CharField(required=False, allow_blank=True, default='asap')
    pickup_minutes = serializers.IntegerField(required=False, allow_null=True)
    hold_on_create = serializers.BooleanField(required=False, default=False)
    offer_code = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('At least one item is required.')
        return value

    def validate(self, attrs):
        service_type = attrs['service_type']
        if service_type == 'dine_in':
            if not attrs.get('table_id') and not (attrs.get('table_number') or '').strip():
                raise serializers.ValidationError(
                    {'table_number': 'Select a table for dine-in orders.'}
                )
        elif service_type == 'delivery':
            if not (attrs.get('customer_name') or '').strip():
                raise serializers.ValidationError({'customer_name': 'Customer name is required.'})
            if not (attrs.get('customer_phone') or '').strip():
                raise serializers.ValidationError({'customer_phone': 'Customer phone is required.'})
            if not (attrs.get('delivery_address_text') or '').strip():
                raise serializers.ValidationError(
                    {'delivery_address_text': 'Delivery address is required.'}
                )
            if not (attrs.get('delivery_city') or '').strip():
                raise serializers.ValidationError(
                    {'delivery_city': 'Delivery city is required.'}
                )
        elif service_type == 'drive_through':
            if not (attrs.get('vehicle_number') or '').strip():
                raise serializers.ValidationError({'vehicle_number': 'Vehicle number is required.'})
        return attrs


class PosOrderPaySerializer(serializers.Serializer):
    payment_method = serializers.ChoiceField(
        choices=['cash', 'card', 'upi', 'online'],
        default='cash',
    )


class PosOrderUpdateSerializer(serializers.Serializer):
    guest_count = serializers.IntegerField(min_value=1, required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError('No updatable fields provided.')
        return attrs


class PosOrderCreateView(APIView):
    """POST /api/orders/pos/ — create dine-in/takeaway order from POS (→ KDS)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PosOrderCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=serializer.validated_data['branch_id'],
        )
        from rb.branch_querysets import validate_branch_allows_orders

        try:
            validate_branch_allows_orders(branch)
        except serializers.ValidationError as exc:
            return validation_error_response(exc.detail)
        try:
            assert_pos_branch_access(request.user, branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            line_items = build_pos_line_items(branch.id, serializer.validated_data['items'])
        except ValueError as exc:
            msg = exc.args[0]
            if isinstance(msg, dict) and 'unavailable_items' in msg:
                return validation_error_response(
                    msg,
                    message='Some items are no longer available.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return validation_error_response({'items': str(msg)})

        if serializer.validated_data['service_type'] == 'delivery':
            from rb.delivery_zone_services import validate_delivery_zone_fields

            zone_error = validate_delivery_zone_fields(
                branch=branch,
                restaurant=branch.restaurant,
                city=serializer.validated_data.get('delivery_city', ''),
                area=serializer.validated_data.get('delivery_area', ''),
                latitude=serializer.validated_data.get('delivery_latitude'),
                longitude=serializer.validated_data.get('delivery_longitude'),
            )
            if zone_error:
                return validation_error_response({'delivery_city': zone_error})

        offer = None
        offer_discount = Decimal('0')
        offer_free_delivery = False
        offer_code = (serializer.validated_data.get('offer_code') or '').strip()
        if offer_code:
            from rb.offer_services import resolve_offer_for_order
            from rb.order_totals_services import subtotal_from_line_items

            subtotal = subtotal_from_line_items(line_items)
            delivery_fee = Decimal('0')
            if serializer.validated_data['service_type'] == 'delivery':
                from rb.branch_settings_services import get_branch_delivery_fee

                delivery_fee = get_branch_delivery_fee(branch)
            try:
                customer_phone = (serializer.validated_data.get('customer_phone') or '').strip()
                offer, offer_discount, offer_free_delivery = resolve_offer_for_order(
                    offer_code,
                    user=request.user,
                    restaurant_id=branch.restaurant_id,
                    subtotal=subtotal,
                    delivery_fee=delivery_fee,
                    line_items=line_items,
                    service_type=serializer.validated_data['service_type'],
                    branch_id=branch.id,
                    customer_phone=customer_phone,
                )
            except ValueError as exc:
                return validation_error_response({'offer_code': str(exc)})

        try:
            order = create_pos_order(
                user=request.user,
                branch=branch,
                service_type=serializer.validated_data['service_type'],
                line_items=line_items,
                idempotency_key=serializer.validated_data['idempotency_key'],
                table_id=serializer.validated_data.get('table_id'),
                table_number=serializer.validated_data.get('table_number', ''),
                guest_count=serializer.validated_data.get('guest_count', 1),
                special_instructions=serializer.validated_data.get('special_instructions', ''),
                payment_method=serializer.validated_data.get('payment_method', 'cash'),
                customer_name=serializer.validated_data.get('customer_name', ''),
                customer_phone=serializer.validated_data.get('customer_phone', ''),
                delivery_address_text=serializer.validated_data.get('delivery_address_text', ''),
                vehicle_number=serializer.validated_data.get('vehicle_number', ''),
                vehicle_type=serializer.validated_data.get('vehicle_type', 'sedan'),
                vehicle_color=serializer.validated_data.get('vehicle_color', ''),
                pickup_slot=serializer.validated_data.get('pickup_slot', 'asap'),
                pickup_minutes=serializer.validated_data.get('pickup_minutes'),
                hold_on_create=serializer.validated_data.get('hold_on_create', False),
                offer=offer,
                offer_discount=offer_discount,
                offer_free_delivery=offer_free_delivery,
            )
        except serializers.ValidationError as exc:
            return validation_error_response(exc.detail)
        except ValueError as exc:
            return validation_error_response({'detail': str(exc)})

        if not serializer.validated_data.get('hold_on_create'):
            from rb.pos_services import notify_pos_order_created

            notify_pos_order_created(order)

        order = (
            Order.objects.filter(pk=order.pk)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .first()
        )
        held = serializer.validated_data.get('hold_on_create', False)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order held' if held else 'Order sent to kitchen',
            status=status.HTTP_201_CREATED,
        )


class PosOrderPayView(APIView):
    """
    DEPRECATED — prefer POST /api/bills/<bill_id>/payments/ (bill-payments flow).

    Legacy shortcut that marks a POS order paid in one shot. Kept for backward
    compatibility with older clients or integrations that predate multi-tender
    bill payments, split bills, and Razorpay checkout sessions. The active POS
    UI (PosPaymentSection) uses /api/bills/<id>/payments/ and checkout payments
    instead; nothing in this repository calls this route anymore.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        serializer = PosOrderPaySerializer(data=request.data)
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
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        payment_method = serializer.validated_data['payment_method']
        bill = Bill.objects.filter(order_id=order.pk).first()
        if bill and bill.status == Bill.Status.UNPAID:
            from rb.bill_payment_services import _bill_balance_due, record_bill_payment

            balance = _bill_balance_due(bill)
            if balance <= 0:
                balance = bill.total
            try:
                _, bill, _ = record_bill_payment(
                    bill=bill,
                    user=request.user,
                    amount=balance,
                    method=payment_method,
                )
            except ValueError as exc:
                return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)
        else:
            order = complete_pos_order(
                order=order,
                user=request.user,
                payment_method=payment_method,
            )
        order = (
            Order.objects.filter(pk=order.pk)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .first()
        )
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Payment recorded — table released',
        )


class OrderGenerateBillView(APIView):
    """POST /api/orders/<pk>/bill/ — generate or return bill for a POS order."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant').prefetch_related('items'),
            pk=pk,
        )
        if order.order_source != Order.OrderSource.POS:
            return error_response('Bill generation is only supported for POS orders.', status=status.HTTP_400_BAD_REQUEST)
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            bill, created = generate_order_bill(order)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        bill = Bill.objects.select_related('order', 'order__branch').get(pk=bill.pk)
        return success_response(
            BillSerializer(bill).data,
            message='Bill generated',
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class PosOrderUpdateView(APIView):
    """GET/PATCH /api/orders/<pk>/ — POS order detail and updates."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        from rb.bill_services import get_active_bill_for_order
        from rb.order_amend_serializers import OrderAmendmentSerializer
        from rb.split_bill_services import order_has_stale_splits

        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant', 'user')
            .prefetch_related('items', 'amendments', 'amendments__amended_by'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        data = TakeawayOrderSerializer(order).data
        data['amendments'] = OrderAmendmentSerializer(order.amendments.all(), many=True).data
        data['is_split'] = order.is_split
        data['split_stale_after_amend'] = order_has_stale_splits(order)
        active_bill = get_active_bill_for_order(order)
        data['active_bill'] = BillSerializer(active_bill).data if active_bill else None
        return success_response(data)

    def patch(self, request, pk):
        serializer = PosOrderUpdateSerializer(data=request.data, partial=True)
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
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        if 'guest_count' not in serializer.validated_data:
            return validation_error_response({'guest_count': 'This field is required.'})

        try:
            order = update_pos_order_guest_count(
                order=order,
                guest_count=serializer.validated_data['guest_count'],
                user=request.user,
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        order = (
            Order.objects.filter(pk=order.pk)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .first()
        )
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order updated',
        )


class PosOrderCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default='')


class PosOrderStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=['ready', 'collected'])


class PosOrderCancelView(APIView):
    """POST /api/orders/<pk>/cancel/ — cancel a POS order."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        serializer = PosOrderCancelSerializer(data=request.data)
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
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            order = cancel_pos_order(
                order=order,
                user=request.user,
                reason=serializer.validated_data.get('reason', ''),
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        order = (
            Order.objects.filter(pk=order.pk)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .first()
        )
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order cancelled',
        )


class PosOrderStatusView(APIView):
    """PATCH /api/orders/<pk>/status/ — drive-through status updates from POS."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        serializer = PosOrderStatusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant'),
            pk=pk,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            order = update_pos_drive_through_status(
                order=order,
                user=request.user,
                status=serializer.validated_data['status'],
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        return success_response(
            DriveThroughQueueOrderSerializer(order).data,
            message='Order status updated',
        )


class PosDriveThroughQueueView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/pos/drive-through/queue/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, restaurant_id, branch_id):
        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            restaurant_id=restaurant_id,
        )
        try:
            assert_pos_branch_access(request.user, branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        orders = get_pos_drive_through_queue(branch)
        return success_response(DriveThroughQueueOrderSerializer(orders, many=True).data)


class PosDriveThroughSearchView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/pos/drive-through/search/?q="""

    permission_classes = [IsAuthenticated]

    def get(self, request, restaurant_id, branch_id):
        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            restaurant_id=restaurant_id,
        )
        try:
            assert_pos_branch_access(request.user, branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        query = request.query_params.get('q', '')
        orders = search_pos_drive_through_orders(branch, query)
        return success_response(DriveThroughQueueOrderSerializer(orders, many=True).data)


class PosHeldOrdersListView(APIView):
    """GET /api/orders/pos/held/?branch=<id> — held POS orders for a branch."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        branch_id = request.query_params.get('branch')
        if not branch_id:
            return validation_error_response({'branch': 'This query parameter is required.'})

        branch = get_object_or_404(Branch.objects.select_related('restaurant'), pk=branch_id)
        try:
            assert_pos_branch_access(request.user, branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        rows = []
        for order in get_held_pos_orders(branch):
            from rb.order_models import OrderItem

            item_count = sum(
                item.quantity
                for item in order.items.all()
                if item.item_status != OrderItem.ItemStatus.CANCELLED
            )
            if order.service_type == Order.ServiceType.DINE_IN:
                customer_ref = f'Table {order.table_number}' if order.table_number else 'Dine-in'
            elif order.service_type == Order.ServiceType.DRIVE_THROUGH:
                customer_ref = order.customer_vehicle_number or 'Drive-through'
            elif order.service_type == Order.ServiceType.DELIVERY:
                customer_ref = (order.delivery_instructions or 'Delivery').split('\n')[0].replace('Customer: ', '')
            else:
                customer_ref = f'Token #{order.token_number}' if order.token_number else 'Takeaway'

            rows.append(
                {
                    'id': order.id,
                    'order_number': order.order_number,
                    'service_type': order.service_type,
                    'table_number': order.table_number or '',
                    'token_number': order.token_number,
                    'customer_vehicle_number': order.customer_vehicle_number or '',
                    'delivery_instructions': order.delivery_instructions or '',
                    'item_count': item_count,
                    'total_amount': str(order.total_amount),
                    'held_at': order.held_at,
                    'customer_ref': customer_ref,
                }
            )

        return success_response(rows)


class PosOrderHoldView(APIView):
    """POST /api/orders/pos/<pk>/hold/ — park an in-progress POS order."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant').prefetch_related('items'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            order = hold_pos_order(order=order, user=request.user)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order held',
        )


class PosOrderRecallView(APIView):
    """POST /api/orders/pos/<pk>/recall/ — restore a held POS order to active service."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        from rb.bill_services import get_active_bill_for_order

        order = get_object_or_404(
            Order.objects.select_related('branch', 'branch__restaurant'),
            pk=pk,
            order_source=Order.OrderSource.POS,
        )
        try:
            assert_pos_branch_access(request.user, order.branch, request=request)
        except PermissionError as exc:
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            order = recall_pos_order(order=order, user=request.user)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        data = TakeawayOrderSerializer(order).data
        active_bill = get_active_bill_for_order(order)
        data['active_bill'] = BillSerializer(active_bill).data if active_bill else None
        from rb.order_amend_serializers import OrderAmendmentSerializer

        data['amendments'] = OrderAmendmentSerializer(order.amendments.all(), many=True).data

        return success_response(
            data,
            message='Order recalled',
        )


class PosOrderTransferTableSerializer(serializers.Serializer):
    new_table_id = serializers.IntegerField(min_value=1)


class PosOrderTransferTableView(APIView):
    """POST /api/orders/pos/<pk>/transfer-table/ — move a dine-in order to another table."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        from rb.bill_services import get_active_bill_for_order
        from rb.pos_services import transfer_pos_order_table

        serializer = PosOrderTransferTableSerializer(data=request.data)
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
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        try:
            order = transfer_pos_order_table(
                order=order,
                new_table_id=serializer.validated_data['new_table_id'],
                user=request.user,
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        data = TakeawayOrderSerializer(order).data
        active_bill = get_active_bill_for_order(order)
        data['active_bill'] = BillSerializer(active_bill).data if active_bill else None
        from rb.order_amend_serializers import OrderAmendmentSerializer

        data['amendments'] = OrderAmendmentSerializer(order.amendments.all(), many=True).data

        return success_response(
            data,
            message='Order transferred',
        )


class PosOrderDiscountSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=['percent', 'flat'])
    value = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default='')
    manager_pin = serializers.CharField(required=False, allow_blank=True, default='')


class PosOrderDiscountView(APIView):
    """POST /api/orders/pos/<pk>/discount/ — apply or replace a post-tax bill discount."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        from rb.bill_services import get_active_bill_for_order
        from rb.pos_discount_services import MANAGER_PIN_ERROR, apply_pos_bill_discount

        serializer = PosOrderDiscountSerializer(data=request.data)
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
            return error_response(str(exc), status=status.HTTP_403_FORBIDDEN)

        bill = get_active_bill_for_order(order)
        if bill is None:
            return error_response('Generate a bill before applying a discount.', status=status.HTTP_400_BAD_REQUEST)

        try:
            bill = apply_pos_bill_discount(
                bill=bill,
                user=request.user,
                discount_type=serializer.validated_data['type'],
                value=serializer.validated_data['value'],
                reason=serializer.validated_data.get('reason', ''),
                manager_pin=serializer.validated_data.get('manager_pin', ''),
            )
        except PermissionError:
            return error_response(MANAGER_PIN_ERROR, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        return success_response(
            BillSerializer(bill).data,
            message='Discount updated',
        )
