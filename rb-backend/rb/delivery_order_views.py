from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.delivery_dispatch_services import maybe_auto_dispatch_after_ready
from rb.delivery_order_services import validate_delivery_status_transition
from rb.order_models import Order
from rb.restaurant_permissions import IsBranchStaffOrOwnerForOrders, get_branch_for_user
from rb.takeaway_serializers import TakeawayOrderSerializer, TakeawayOrderStatusSerializer
from rb.takeaway_services import (
    TERMINAL_STATUSES,
    default_estimated_ready_at,
    log_order_status_change,
    notify_order_ready_to_customer,
)
from rb.utils import error_response, success_response, validation_error_response


def _get_delivery_order_for_branch(branch, pk):
    order = Order.objects.filter(
        pk=pk,
        service_type=Order.ServiceType.DELIVERY,
    ).first()
    if order is None:
        return None, error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
    if order.branch_id != branch.id:
        return None, error_response(
            'You do not have permission to access this order.',
            status=status.HTTP_403_FORBIDDEN,
        )
    return order, None


class BranchDeliveryOrdersListView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/delivery-orders/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForOrders]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        qs = (
            Order.objects.filter(branch=branch, service_type=Order.ServiceType.DELIVERY)
            .select_related('user', 'restaurant', 'branch', 'delivery_address', 'delivery_agent')
            .prefetch_related('items', 'status_logs')
            .order_by('-created_at')
        )

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        if queue := request.query_params.get('queue'):
            if queue == 'new':
                qs = qs.filter(status=Order.Status.PENDING)
            elif queue == 'preparing':
                qs = qs.filter(
                    status__in=[Order.Status.CONFIRMED, Order.Status.ACCEPTED, Order.Status.PREPARING]
                )
            elif queue == 'ready':
                qs = qs.filter(status=Order.Status.READY)
            elif queue == 'completed':
                qs = qs.filter(
                    status__in=[
                        Order.Status.OUT_FOR_DELIVERY,
                        Order.Status.PICKED_UP,
                        Order.Status.DELIVERED,
                        Order.Status.COMPLETED,
                        Order.Status.CANCELLED,
                        Order.Status.REJECTED,
                    ]
                )

        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
            )

        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 50)), 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        return success_response(
            {
                'results': TakeawayOrderSerializer(page_qs, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )


class DeliveryOrderStatusUpdateView(APIView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/delivery-orders/<id>/status/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForOrders]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        scoped_order, err = _get_delivery_order_for_branch(branch, pk)
        if err:
            return err

        order = (
            Order.objects.select_for_update()
            .filter(pk=pk, branch=branch, service_type=Order.ServiceType.DELIVERY)
            .select_related('user', 'restaurant', 'branch', 'delivery_address')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        serializer = TakeawayOrderStatusSerializer(data=request.data, context={'branch': branch})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        submitted_version = serializer.validated_data['version']
        new_status = serializer.validated_data['status']

        if submitted_version != order.version:
            return error_response(
                'This order was just updated by someone else.',
                status=status.HTTP_409_CONFLICT,
            )

        if order.status in TERMINAL_STATUSES:
            return error_response(f'Cannot update order with status: {order.status}.', 400)

        if not validate_delivery_status_transition(order.status, new_status):
            return error_response(
                f"Cannot move order from '{order.status}' to '{new_status}'.",
                400,
            )

        from inventory.services import DEDUCTION_TRIGGER_STATUSES, InsufficientStockError, assert_sufficient_stock_for_order

        if new_status in DEDUCTION_TRIGGER_STATUSES:
            try:
                assert_sufficient_stock_for_order(order)
            except InsufficientStockError as exc:
                return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        old_status = order.status
        order.status = new_status
        update_fields = ['status', 'version', 'updated_at']

        if new_status in (Order.Status.CONFIRMED, Order.Status.ACCEPTED):
            prep_minutes = serializer.validated_data.get('prep_minutes')
            if prep_minutes is None:
                return error_response(
                    'prep_minutes is required when accepting an order.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            order.estimated_ready_at = timezone.now() + timedelta(minutes=prep_minutes)
            update_fields.append('estimated_ready_at')

        if new_status == Order.Status.REJECTED:
            order.rejection_reason = serializer.validated_data.get('rejection_reason', '').strip()
            update_fields.append('rejection_reason')

        if new_status == Order.Status.CANCELLED:
            order.cancelled_reason = serializer.validated_data.get('cancelled_reason', '').strip()
            order.cancelled_at = timezone.now()
            order.cancelled_by = request.user
            update_fields.extend(['cancelled_reason', 'cancelled_at', 'cancelled_by'])

        order.version += 1
        order.save(update_fields=update_fields)
        log_order_status_change(order, old_status, new_status, changed_by=request.user)

        if new_status in (Order.Status.CONFIRMED, Order.Status.ACCEPTED):
            from rb.kds_aggregation_service import on_order_became_eligible_for_aggregation
            from rb.kds_realtime import broadcast_kds_aggregates_for_branch

            on_order_became_eligible_for_aggregation(order)
            broadcast_kds_aggregates_for_branch(
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                event='order_accepted',
            )

        if new_status in (Order.Status.CANCELLED, Order.Status.REJECTED):
            from rb.kds_realtime import broadcast_kds_aggregates_for_branch

            broadcast_kds_aggregates_for_branch(
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                event='order_removed',
            )

        if new_status == Order.Status.READY:
            notify_order_ready_to_customer(order)
            maybe_auto_dispatch_after_ready(order, already_locked=True)

        order.refresh_from_db()
        order = (
            Order.objects.prefetch_related('items', 'status_logs')
            .select_related('user', 'restaurant', 'branch', 'delivery_address', 'delivery_agent')
            .get(pk=order.pk)
        )
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order status updated',
        )
