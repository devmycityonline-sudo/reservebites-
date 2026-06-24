from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import Order
from rb.restaurant_permissions import IsBranchStaffOrOwnerForKds, get_branch_for_user
from rb.takeaway_serializers import TakeawayOrderSerializer, TakeawayOrderStatusSerializer
from rb.takeaway_services import (
    QUEUE_STATUSES,
    TERMINAL_STATUSES,
    default_estimated_ready_at,
    get_takeaway_settings,
    log_order_status_change,
    normalize_staff_target_status,
    notify_order_ready_to_customer,
    validate_takeaway_status_transition,
)
from rb.utils import error_response, success_response, validation_error_response


def _kds_orders_for_branch(branch):
    return (
        Order.objects.filter(
            branch=branch,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.KIOSK,
        )
        .select_related('user', 'restaurant', 'branch', 'kiosk')
        .prefetch_related('items', 'status_logs')
    )


def _get_kds_order_for_branch(branch, pk):
    order = Order.objects.filter(
        pk=pk,
        branch=branch,
        service_type=Order.ServiceType.DINE_IN,
        order_source=Order.OrderSource.KIOSK,
    ).first()
    if order is None:
        return None, error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
    return order, None


class KdsQueueView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/kds/queue/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        qs = _kds_orders_for_branch(branch).filter(status__in=QUEUE_STATUSES)

        since = request.query_params.get('since')
        if since:
            parsed = parse_datetime(since)
            if parsed is None:
                return error_response('Invalid since timestamp.', 400)
            if timezone.is_naive(parsed):
                parsed = timezone.make_aware(parsed)
            qs = qs.filter(updated_at__gt=parsed)

        if search := request.query_params.get('search', '').strip():
            token_filter = Q()
            if search.isdigit():
                token_filter = Q(token_number=int(search))
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(table_number__icontains=search)
                | Q(kiosk__name__icontains=search)
                | token_filter
            )

        qs = qs.order_by('created_at')
        return success_response(TakeawayOrderSerializer(qs, many=True).data)


class KdsOrderDetailView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/kds/orders/<id>/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def get(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        order, err = _get_kds_order_for_branch(branch, pk)
        if err:
            return err
        order = (
            Order.objects.select_related('user', 'restaurant', 'branch', 'kiosk')
            .prefetch_related('items', 'status_logs')
            .get(pk=pk)
        )
        return success_response(TakeawayOrderSerializer(order).data)


class KdsOrderStatusView(APIView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/kds/orders/<id>/status/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        scoped_order, err = _get_kds_order_for_branch(branch, pk)
        if err:
            return err

        order = (
            Order.objects.select_for_update()
            .filter(
                pk=pk,
                branch=branch,
                service_type=Order.ServiceType.DINE_IN,
                order_source=Order.OrderSource.KIOSK,
            )
            .select_related('user', 'restaurant', 'branch', 'kiosk')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        serializer = TakeawayOrderStatusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        submitted_version = serializer.validated_data['version']
        new_status = normalize_staff_target_status(serializer.validated_data['status'])

        if submitted_version != order.version:
            return error_response(
                'This order was just updated by someone else.',
                status=status.HTTP_409_CONFLICT,
            )

        if order.status in TERMINAL_STATUSES:
            return error_response(f'Cannot update order with status: {order.status}.', 400)

        if not validate_takeaway_status_transition(order.status, new_status):
            return error_response(
                f"Cannot move order from '{order.status}' to '{new_status}'.",
                400,
            )

        old_status = order.status
        order.status = new_status
        update_fields = ['status', 'version', 'updated_at']

        if new_status in (Order.Status.ACCEPTED, Order.Status.CONFIRMED):
            settings_obj = get_takeaway_settings(branch)
            order.estimated_ready_at = default_estimated_ready_at(settings_obj.avg_prep_time_minutes)
            update_fields.append('estimated_ready_at')

        if new_status == Order.Status.REJECTED:
            order.rejection_reason = serializer.validated_data.get('rejection_reason', '').strip()
            update_fields.append('rejection_reason')

        if new_status == Order.Status.CANCELLED:
            order.cancelled_reason = serializer.validated_data.get('cancelled_reason', '').strip()
            order.cancelled_at = timezone.now()
            order.cancelled_by = request.user
            update_fields.extend(['cancelled_reason', 'cancelled_at', 'cancelled_by'])

        if new_status in (Order.Status.PICKED_UP, Order.Status.COMPLETED):
            order.picked_up_at = timezone.now()
            update_fields.append('picked_up_at')
            if new_status == Order.Status.PICKED_UP:
                order.status = Order.Status.COMPLETED
                update_fields = ['status', 'version', 'updated_at', 'picked_up_at']

        order.version += 1
        order.save(update_fields=update_fields)
        log_order_status_change(order, old_status, order.status, changed_by=request.user)

        if new_status in (Order.Status.READY, Order.Status.READY_FOR_PICKUP):
            notify_order_ready_to_customer(order)

        order = Order.objects.prefetch_related('items').select_related(
            'user', 'restaurant', 'branch', 'kiosk'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order status updated',
        )
