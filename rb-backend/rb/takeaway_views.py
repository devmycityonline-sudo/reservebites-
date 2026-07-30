import datetime
from datetime import timedelta

from django.db import transaction
from django.db.models import Avg, Count, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import Order
from rb.restaurant_permissions import (
    IsBranchOwner,
    IsBranchStaffOrOwnerForTakeaway,
    get_branch_for_user,
    get_owner_branch_or_404,
)
from rb.takeaway_serializers import (
    OrderTrackSerializer,
    TakeawayOrderCancelSerializer,
    TakeawayOrderCreateSerializer,
    TakeawayOrderSerializer,
    TakeawayOrderStatusSerializer,
    TakeawaySettingsSerializer,
)
from rb.business_timezone import (
    business_day_bounds,
    business_localdate,
    filter_on_business_date,
)
from rb.takeaway_services import (
    ACTIVE_TAKEAWAY_STATUSES,
    QUEUE_STATUSES,
    TERMINAL_STATUSES,
    default_estimated_ready_at,
    get_takeaway_settings,
    log_order_status_change,
    notify_order_ready_to_customer,
    validate_takeaway_status_transition,
)
from rb.utils import error_response, success_response, validation_error_response


def _get_pickup_order_for_branch(branch, pk):
    order = Order.objects.filter(
        pk=pk,
        service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
    ).first()
    if order is None:
        return None, error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
    if order.branch_id != branch.id:
        return None, error_response(
            'You do not have permission to access this order.',
            status=status.HTTP_403_FORBIDDEN,
        )
    return order, None


def _pickup_queue_queryset(branch, request):
    qs = (
        Order.objects.filter(branch=branch)
        .select_related('user', 'restaurant', 'branch', 'kiosk')
        .prefetch_related('items')
        .order_by('-created_at')
    )
    if request.query_params.get('pickup_queue') in ('true', '1', 'yes'):
        return qs.filter(
            service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
        )
    return qs.filter(service_type=Order.ServiceType.TAKEAWAY)


def _takeaway_queue_queryset(branch):
    """Active takeaway pickup queue — all sources (app, kiosk, pos)."""
    return (
        Order.objects.filter(
            branch=branch,
            service_type=Order.ServiceType.TAKEAWAY,
        )
        .exclude(status__in=TERMINAL_STATUSES)
        .select_related('user', 'restaurant', 'branch', 'kiosk')
        .prefetch_related('items', 'status_logs')
    )


def _takeaway_completed_queryset(branch, *, limit=100):
    """Terminal takeaway orders for today (Completed tab), capped for the live hub."""
    today = timezone.localdate()
    return (
        Order.objects.filter(
            branch=branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status__in=TERMINAL_STATUSES,
            created_at__date=today,
        )
        .select_related('user', 'restaurant', 'branch', 'kiosk')
        .prefetch_related('items', 'status_logs')
        .order_by('-updated_at')[:limit]
    )


class CreateTakeawayOrderView(APIView):
    """POST /api/orders/takeaway/"""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = TakeawayOrderCreateSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            errors = serializer.errors
            if 'unavailable_items' in errors:
                return validation_error_response(
                    errors,
                    message='Some items are no longer available.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return validation_error_response(errors)
        order = serializer.save()
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Takeaway order placed successfully',
            status=status.HTTP_201_CREATED,
        )


class TakeawayOrderListView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/takeaway-orders/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        qs = _pickup_queue_queryset(branch, request)

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(user__username__icontains=search)
            )

        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        if date_from:
            try:
                qs = qs.filter(created_at__date__gte=datetime.date.fromisoformat(date_from))
            except ValueError:
                return error_response('Invalid date_from. Use YYYY-MM-DD.', 400)
        if date_to:
            try:
                qs = qs.filter(created_at__date__lte=datetime.date.fromisoformat(date_to))
            except ValueError:
                return error_response('Invalid date_to. Use YYYY-MM-DD.', 400)

        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 20)), 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        if request.query_params.get('pickup_queue') in ('true', '1', 'yes'):
            try:
                from rb.owner_notifications import maybe_notify_kitchen_delay

                active_statuses = (
                    Order.Status.PENDING,
                    Order.Status.ACCEPTED,
                    Order.Status.PREPARING,
                )
                for order in qs.filter(status__in=active_statuses).order_by('estimated_ready_at')[:25]:
                    maybe_notify_kitchen_delay(order)
            except Exception:
                pass

        return success_response(
            {
                'results': TakeawayOrderSerializer(page_qs, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )


class TakeawayOrderDetailView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/takeaway-orders/<id>/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def get(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        order, err = _get_pickup_order_for_branch(branch, pk)
        if err:
            return err
        order = Order.objects.select_related('user', 'restaurant', 'branch').prefetch_related('items').get(pk=pk)
        return success_response(TakeawayOrderSerializer(order).data)


class TakeawayOrderStatusUpdateView(APIView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/takeaway-orders/<id>/status/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        scoped_order, err = _get_pickup_order_for_branch(branch, pk)
        if err:
            return err

        order = (
            Order.objects.select_for_update()
            .filter(
                pk=pk,
                branch=branch,
                service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
            )
            .select_related('user', 'restaurant', 'branch')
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

        if not validate_takeaway_status_transition(order.status, new_status):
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

        if new_status in (Order.Status.ACCEPTED, Order.Status.CONFIRMED):
            prep_minutes = serializer.validated_data['prep_minutes']
            order.estimated_ready_at = timezone.now() + timedelta(minutes=prep_minutes)
            update_fields.append('estimated_ready_at')
            if order.service_type == Order.ServiceType.DRIVE_THROUGH:
                entry = getattr(order, 'queue_entry', None)
                if entry:
                    entry.estimated_ready_at = order.estimated_ready_at
                    entry.save(update_fields=['estimated_ready_at', 'updated_at'])

        if new_status == Order.Status.REJECTED:
            order.rejection_reason = serializer.validated_data.get('rejection_reason', '').strip()
            update_fields.append('rejection_reason')

        if new_status == Order.Status.CANCELLED:
            order.cancelled_reason = serializer.validated_data.get('cancelled_reason', '').strip()
            order.cancelled_at = timezone.now()
            order.cancelled_by = request.user
            update_fields.extend(['cancelled_reason', 'cancelled_at', 'cancelled_by'])

        if new_status == Order.Status.PICKED_UP:
            order.picked_up_at = timezone.now()
            update_fields.append('picked_up_at')

        order.version += 1
        order.save(update_fields=update_fields)
        log_order_status_change(order, old_status, new_status, changed_by=request.user)

        if new_status in (Order.Status.ACCEPTED, Order.Status.CONFIRMED):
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

        if new_status in (Order.Status.READY, Order.Status.READY_FOR_PICKUP):
            notify_order_ready_to_customer(order)

        order.refresh_from_db()
        order = Order.objects.prefetch_related('items').select_related(
            'user', 'restaurant', 'branch'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order status updated',
        )


class TakeawayOrderCancelView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/takeaway-orders/<id>/cancel/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        scoped_order, err = _get_pickup_order_for_branch(branch, pk)
        if err:
            return err

        order = (
            Order.objects.select_for_update()
            .filter(
                pk=pk,
                branch=branch,
                service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
            )
            .select_related('user', 'restaurant', 'branch')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        serializer = TakeawayOrderCancelSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        if order.status in TERMINAL_STATUSES:
            return error_response(f'Cannot cancel order with status: {order.status}.', 400)

        body_version = request.data.get('version')
        if body_version is not None and int(body_version) != order.version:
            return error_response(
                'This order was just updated by someone else.',
                status=status.HTTP_409_CONFLICT,
            )

        if not validate_takeaway_status_transition(order.status, Order.Status.CANCELLED):
            return error_response('This order cannot be cancelled.', 400)

        old_status = order.status
        order.status = Order.Status.CANCELLED
        order.cancelled_reason = serializer.validated_data['cancelled_reason']
        order.version += 1
        order.save(update_fields=['status', 'cancelled_reason', 'version', 'updated_at'])
        log_order_status_change(
            order, old_status, Order.Status.CANCELLED, changed_by=request.user
        )
        from rb.tax_refund_services import record_tax_refund_after_cancel

        record_tax_refund_after_cancel(order, reason=order.cancelled_reason)

        order = Order.objects.prefetch_related('items').select_related(
            'user', 'restaurant', 'branch'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order cancelled',
        )


def _pickup_orders_for_branch(branch):
    """Takeaway and drive-through orders for a branch."""
    return (
        Order.objects.filter(
            branch=branch,
            service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
        )
        .select_related('user', 'restaurant', 'branch', 'queue_entry')
        .prefetch_related('items', 'status_logs')
    )


class TakeawaySettingsView(APIView):
    """GET/PATCH /api/restaurants/my/<rid>/branches/<bid>/takeaway/settings/"""

    permission_classes = [IsAuthenticated, IsBranchOwner]

    def get(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        settings_obj = get_takeaway_settings(branch)
        return success_response(TakeawaySettingsSerializer(settings_obj).data)

    def patch(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        settings_obj = get_takeaway_settings(branch)
        serializer = TakeawaySettingsSerializer(settings_obj, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        settings_obj = serializer.save()
        branch.accepts_takeaway = settings_obj.is_enabled
        branch.save(update_fields=['accepts_takeaway'])
        return success_response(
            TakeawaySettingsSerializer(settings_obj).data,
            message='Takeaway settings updated',
        )


class OwnerTakeawayOrdersView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/takeaway/orders/"""

    permission_classes = [IsAuthenticated, IsBranchOwner]

    def get(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        qs = _pickup_orders_for_branch(branch).order_by('-created_at')

        date_param = request.query_params.get('date')
        filter_date = None
        older_open_count = 0
        if date_param:
            try:
                filter_date = datetime.date.fromisoformat(date_param)
            except ValueError:
                return error_response('Invalid date. Use YYYY-MM-DD.', 400)
            # Strict calendar-day filter in Asia/Kolkata (no older-active spillover).
            qs = filter_on_business_date(qs, 'created_at', filter_date)
            if filter_date == business_localdate():
                day_start, _ = business_day_bounds(filter_date)
                older_open_count = (
                    _pickup_orders_for_branch(branch)
                    .filter(
                        status__in=ACTIVE_TAKEAWAY_STATUSES,
                        created_at__lt=day_start,
                    )
                    .count()
                )

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
            )

        revenue = qs.aggregate(
            total_orders=Count('id'),
            total_revenue=Sum('total_amount'),
            avg_order_value=Avg('total_amount'),
        )

        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 20)), 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        meta = {
            'total_orders': revenue['total_orders'] or 0,
            'total_revenue': str(revenue['total_revenue'] or 0),
            'avg_order_value': str(revenue['avg_order_value'] or 0),
        }
        if filter_date is not None and filter_date == business_localdate():
            meta['older_open_count'] = older_open_count

        return success_response(
            {
                'results': TakeawayOrderSerializer(page_qs, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
                'meta': meta,
            }
        )


class OwnerTakeawayOrderCancelView(APIView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/takeaway/orders/<id>/cancel/"""

    permission_classes = [IsAuthenticated, IsBranchOwner]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        order = (
            Order.objects.select_for_update()
            .filter(
                pk=pk,
                branch=branch,
                service_type__in=[Order.ServiceType.TAKEAWAY, Order.ServiceType.DRIVE_THROUGH],
            )
            .select_related('queue_entry')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        if order.status in {Order.Status.PICKED_UP, Order.Status.COMPLETED}:
            return error_response('Cannot cancel a completed order.', 400)

        reason = (
            request.data.get('cancellation_reason')
            or request.data.get('cancelled_reason')
            or ''
        ).strip()
        if not reason:
            return error_response('Cancellation reason is required.', 400)

        old_status = order.status
        order.status = Order.Status.CANCELLED
        order.cancelled_reason = reason
        order.cancelled_at = timezone.now()
        order.cancelled_by = request.user
        order.version += 1
        order.save(
            update_fields=[
                'status',
                'cancelled_reason',
                'cancelled_at',
                'cancelled_by',
                'version',
                'updated_at',
            ]
        )
        log_order_status_change(order, old_status, Order.Status.CANCELLED, changed_by=request.user)

        if order.service_type == Order.ServiceType.DRIVE_THROUGH:
            from rb.drive_through_services import sync_queue_status_from_order
            from rb.order_models import DriveThroughQueue

            if getattr(order, 'queue_entry', None):
                sync_queue_status_from_order(order, DriveThroughQueue.Status.COLLECTED)

        from rb.tax_refund_services import record_tax_refund_after_cancel

        record_tax_refund_after_cancel(order, reason=order.cancelled_reason)

        order = Order.objects.prefetch_related('items', 'status_logs').select_related(
            'user', 'restaurant', 'branch'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order cancelled',
        )


class TakeawayQueueView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/takeaway/queue/

    Optional ``?queue=completed`` returns today's terminal takeaway orders
    (for Owner Live Orders Completed tab) instead of the active queue.
    """

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)

        if request.query_params.get('queue') == 'completed':
            qs = _takeaway_completed_queryset(branch)
            return success_response(TakeawayOrderSerializer(qs, many=True).data)

        qs = _takeaway_queue_queryset(branch).filter(status__in=QUEUE_STATUSES)

        since = request.query_params.get('since')
        if since:
            parsed = parse_datetime(since)
            if parsed is None:
                return error_response('Invalid since timestamp.', 400)
            if timezone.is_naive(parsed):
                parsed = timezone.make_aware(parsed)
            qs = qs.filter(updated_at__gt=parsed)

        qs = qs.order_by('created_at')
        return success_response(TakeawayOrderSerializer(qs, many=True).data)


class TakeawayStaffOrderDetailView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/takeaway/orders/<id>/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def get(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        order, err = _get_pickup_order_for_branch(branch, pk)
        if err:
            return err
        order = (
            Order.objects.select_related('user', 'restaurant', 'branch', 'queue_entry')
            .prefetch_related('items', 'status_logs')
            .get(pk=pk)
        )
        return success_response(TakeawayOrderSerializer(order).data)


class TakeawayStaffOrderStatusView(TakeawayOrderStatusUpdateView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/takeaway/orders/<id>/status/"""


class CustomerMyOrdersView(APIView):
    """GET /api/orders/my/"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            Order.objects.filter(user=request.user)
            .select_related(
                'restaurant',
                'branch',
                'user',
                'delivery_address',
                'delivery_agent',
                'review',
            )
            .prefetch_related('items__menu_item', 'status_logs')
            .order_by('-created_at')
        )

        if order_type := request.query_params.get('order_type'):
            qs = qs.filter(service_type=order_type)

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 20)), 1), 100)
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


class CustomerMyOrderDetailView(APIView):
    """GET /api/orders/my/<id>/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = (
            Order.objects.filter(pk=pk, user=request.user)
            .select_related(
                'restaurant',
                'branch',
                'user',
                'delivery_address',
                'delivery_agent',
                'review',
            )
            .prefetch_related('items__menu_item', 'status_logs')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(TakeawayOrderSerializer(order).data)


class CustomerMyOrderCancelView(APIView):
    """PATCH /api/orders/my/<id>/cancel/"""

    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request, pk):
        order = Order.objects.select_for_update().filter(pk=pk, user=request.user).first()
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        if order.status != Order.Status.PENDING:
            return error_response('Order cannot be cancelled after it has been accepted.', 400)

        reason = (
            request.data.get('cancellation_reason')
            or request.data.get('cancelled_reason')
            or 'Cancelled by customer'
        ).strip()

        old_status = order.status
        order.status = Order.Status.CANCELLED
        order.cancelled_reason = reason
        order.cancelled_at = timezone.now()
        order.cancelled_by = request.user
        order.version += 1
        order.save(
            update_fields=[
                'status',
                'cancelled_reason',
                'cancelled_at',
                'cancelled_by',
                'version',
                'updated_at',
            ]
        )
        log_order_status_change(order, old_status, Order.Status.CANCELLED, changed_by=request.user)

        if order.service_type == Order.ServiceType.DRIVE_THROUGH:
            from rb.drive_through_services import sync_queue_status_from_order
            from rb.order_models import DriveThroughQueue

            if getattr(order, 'queue_entry', None):
                sync_queue_status_from_order(order, DriveThroughQueue.Status.COLLECTED)

        from rb.tax_refund_services import record_tax_refund_after_cancel

        record_tax_refund_after_cancel(order, reason=order.cancelled_reason)

        order = Order.objects.prefetch_related('items', 'status_logs').select_related(
            'user', 'restaurant', 'branch'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order cancelled',
        )


class TrackOrderView(APIView):
    """GET /api/orders/track/<order_number>/ — customer owner only."""

    permission_classes = [IsAuthenticated]

    def get(self, request, order_number):
        order = (
            Order.objects.filter(order_number=order_number, user=request.user)
            .select_related('branch', 'restaurant', 'delivery_address', 'delivery_agent')
            .prefetch_related('items', 'status_logs')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(OrderTrackSerializer(order).data)
