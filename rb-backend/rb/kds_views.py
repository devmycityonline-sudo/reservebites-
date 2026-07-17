"""KDS REST views.

Note: concurrent KDS device slots are enforced on the WebSocket consumer path only.
These REST endpoints are a secondary/fallback poll path when WS is unavailable; they
do not acquire KDS slots. Primary KDS usage should connect via WebSocket.
"""

from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.models import Notification
from rb.order_models import Order, OrderItem, KitchenPrepBatch
from rb.restaurant_permissions import IsBranchStaffOrOwnerForKds, get_branch_for_user
from rb.takeaway_serializers import TakeawayOrderSerializer, TakeawayOrderStatusSerializer
from rb.delivery_order_services import validate_delivery_status_transition
from rb.delivery_dispatch_services import maybe_auto_dispatch_after_ready
from rb.takeaway_services import (
    QUEUE_STATUSES,
    TERMINAL_STATUSES,
    log_order_status_change,
    normalize_staff_target_status,
    notify_order_ready_to_customer,
    validate_takeaway_status_transition,
)

KDS_SERVICE_TYPES = (
    Order.ServiceType.DINE_IN,
    Order.ServiceType.DELIVERY,
    Order.ServiceType.TAKEAWAY,
    Order.ServiceType.DRIVE_THROUGH,
)
from rb.utils import error_response, success_response, validation_error_response


class KdsQueueOrderSerializer(TakeawayOrderSerializer):
    """Queue ticket payload with server-computed ageing fields."""

    elapsed_seconds = serializers.SerializerMethodField()
    prep_minutes = serializers.SerializerMethodField()
    accepted_at = serializers.SerializerMethodField()
    ageing_tier = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()

    class Meta(TakeawayOrderSerializer.Meta):
        fields = TakeawayOrderSerializer.Meta.fields + [
            'elapsed_seconds',
            'prep_minutes',
            'accepted_at',
            'ageing_tier',
            'is_overdue',
        ]

    def _ageing_for(self, order):
        cache = self.context.setdefault('_kds_ageing_cache', {})
        if order.pk not in cache:
            from rb.kds_queue_service import compute_kds_ticket_ageing

            cache[order.pk] = compute_kds_ticket_ageing(order)
        return cache[order.pk]

    def get_elapsed_seconds(self, order):
        return self._ageing_for(order)['elapsed_seconds']

    def get_prep_minutes(self, order):
        return self._ageing_for(order)['prep_minutes']

    def get_accepted_at(self, order):
        return self._ageing_for(order)['accepted_at']

    def get_ageing_tier(self, order):
        return self._ageing_for(order)['ageing_tier']

    def get_is_overdue(self, order):
        return self._ageing_for(order)['is_overdue']


class KdsOrderBumpSerializer(serializers.Serializer):
    version = serializers.IntegerField()


class KdsItemStatusSerializer(serializers.Serializer):
    kitchen_status = serializers.ChoiceField(
        choices=[
            OrderItem.KitchenStatus.PREPARING,
            OrderItem.KitchenStatus.READY,
            OrderItem.KitchenStatus.SERVED,
        ],
    )
    table_number = serializers.CharField(max_length=50)


def _matching_kds_items_for_table(*, branch, anchor: OrderItem, table_number: str):
    """Match kitchen items on the anchor order only (not other rounds on the same table)."""
    normalized_table = (table_number or '').strip()
    anchor_table = (anchor.order.table_number or '').strip()
    if normalized_table and anchor_table and normalized_table != anchor_table:
        return OrderItem.objects.none()

    qs = OrderItem.objects.filter(
        order_id=anchor.order_id,
        menu_item_id=anchor.menu_item_id,
        order__branch=branch,
        order__service_type=Order.ServiceType.DINE_IN,
        item_status=OrderItem.ItemStatus.ACTIVE,
    ).exclude(order__status__in=TERMINAL_STATUSES)

    if anchor.variant_id:
        qs = qs.filter(variant_id=anchor.variant_id)
    else:
        qs = qs.filter(variant__isnull=True)

    if anchor.kitchen_status != OrderItem.KitchenStatus.SERVED:
        qs = qs.exclude(kitchen_status=OrderItem.KitchenStatus.SERVED)

    return qs.select_related('order', 'order__user')


def _notify_kds_item_status(*, items, item_name: str, kitchen_status: str):
    if kitchen_status not in (
        OrderItem.KitchenStatus.PREPARING,
        OrderItem.KitchenStatus.READY,
    ):
        return

    if kitchen_status == OrderItem.KitchenStatus.PREPARING:
        title = 'Being Prepared'
        message = f'Your {item_name} is being prepared 👨‍🍳'
    else:
        title = 'Ready to Serve!'
        message = f'Your {item_name} is ready 🍽️'

    notified_user_ids = set()
    for item in items:
        order = item.order
        user_id = order.user_id
        if not user_id or user_id in notified_user_ids:
            continue
        notified_user_ids.add(user_id)
        Notification.objects.create(
            user_id=user_id,
            type=Notification.NotificationType.NEW_ORDER,
            title=title,
            message=message,
            redirect_url=f'/pickup-tracking/{order.order_number}',
        )


def _kds_orders_for_branch(branch):
    return (
        Order.objects.filter(
            branch=branch,
            service_type__in=KDS_SERVICE_TYPES,
        )
        .select_related('user', 'restaurant', 'branch', 'kiosk', 'delivery_address')
        .prefetch_related('items', 'status_logs')
    )


def _get_kds_order_for_branch(branch, pk):
    order = Order.objects.filter(
        pk=pk,
        branch=branch,
        service_type__in=KDS_SERVICE_TYPES,
    ).first()
    if order is None:
        return None, error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
    return order, None


def _normalize_kds_target_status(order, status_value):
    """Map staff KDS action aliases to canonical statuses per service type."""
    if order.service_type == Order.ServiceType.DELIVERY:
        if status_value in (Order.Status.ACCEPTED, 'accepted'):
            return Order.Status.CONFIRMED
        aliases = {
            'ready_for_pickup': Order.Status.READY,
        }
        return aliases.get(status_value, status_value)

    return normalize_staff_target_status(status_value)


def _validate_kds_status_transition(order, current_status, new_status):
    if order.service_type == Order.ServiceType.DELIVERY:
        return validate_delivery_status_transition(current_status, new_status)
    return validate_takeaway_status_transition(current_status, new_status)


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
        return success_response(KdsQueueOrderSerializer(qs, many=True).data)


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
                service_type__in=KDS_SERVICE_TYPES,
            )
            .select_related('user', 'restaurant', 'branch', 'kiosk', 'delivery_address')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        serializer = TakeawayOrderStatusSerializer(data=request.data, context={'branch': branch})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        submitted_version = serializer.validated_data['version']
        new_status = _normalize_kds_target_status(order, serializer.validated_data['status'])

        if submitted_version != order.version:
            return error_response(
                'This order was just updated by someone else.',
                status=status.HTTP_409_CONFLICT,
            )

        if order.status in TERMINAL_STATUSES:
            return error_response(f'Cannot update order with status: {order.status}.', 400)

        if not _validate_kds_status_transition(order, order.status, new_status):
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
            if order.service_type == Order.ServiceType.DELIVERY and order.status == Order.Status.READY:
                maybe_auto_dispatch_after_ready(order, already_locked=True)

        order = Order.objects.prefetch_related('items').select_related(
            'user', 'restaurant', 'branch', 'kiosk'
        ).get(pk=order.pk)
        return success_response(
            TakeawayOrderSerializer(order).data,
            message='Order status updated',
        )


class KdsItemStatusView(APIView):
    """PATCH /api/restaurants/my/<rid>/branches/<bid>/kds/items/<item_id>/status/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, item_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)

        serializer = KdsItemStatusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        anchor = (
            OrderItem.objects.select_related('order')
            .filter(
                pk=item_id,
                order__branch=branch,
                order__service_type=Order.ServiceType.DINE_IN,
            )
            .exclude(order__status__in=TERMINAL_STATUSES)
            .first()
        )
        if anchor is None:
            return error_response('Order item not found.', status=status.HTTP_404_NOT_FOUND)

        table_number = serializer.validated_data['table_number'].strip()
        new_status = serializer.validated_data['kitchen_status']

        matching_items = list(
            _matching_kds_items_for_table(
                branch=branch,
                anchor=anchor,
                table_number=table_number,
            )
        )
        if not matching_items:
            return error_response('No matching items found for this table.', status=status.HTTP_404_NOT_FOUND)

        matching_ids = [item.pk for item in matching_items]
        updated_count = OrderItem.objects.filter(pk__in=matching_ids).update(
            kitchen_status=new_status,
        )

        _notify_kds_item_status(
            items=matching_items,
            item_name=anchor.menu_item_name,
            kitchen_status=new_status,
        )

        return success_response(
            {
                'updated_count': updated_count,
                'kitchen_status': new_status,
                'menu_item_id': anchor.menu_item_id,
                'variant_id': anchor.variant_id,
                'table_number': table_number,
            },
            message='Item kitchen status updated',
        )


class KdsAggregateView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/kds/aggregate/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        from rb.kds_aggregation_service import get_active_aggregate_groups

        tiles = get_active_aggregate_groups(branch_id=branch.id)
        return success_response(tiles)


class KdsBatchStartPrepView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/kds/batches/<batch_id>/start-prep/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id, batch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        batch = KitchenPrepBatch.objects.filter(pk=batch_id, branch=branch).first()
        if batch is None:
            return error_response('Batch not found.', status=status.HTTP_404_NOT_FOUND)

        from rb.kds_aggregation_service import start_prep_batch
        from rb.kds_realtime import broadcast_kds_aggregates_for_branch

        try:
            start_prep_batch(batch=batch, changed_by=request.user)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        broadcast_kds_aggregates_for_branch(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            event='batch_started',
        )
        from rb.kds_aggregation_service import get_active_aggregate_groups

        return success_response(
            get_active_aggregate_groups(branch_id=branch.id),
            message='Prep started for batch',
        )


class KdsBatchMarkReadyView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/kds/batches/<batch_id>/mark-ready/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id, batch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        batch = KitchenPrepBatch.objects.filter(pk=batch_id, branch=branch).first()
        if batch is None:
            return error_response('Batch not found.', status=status.HTTP_404_NOT_FOUND)

        from rb.kds_aggregation_service import get_active_aggregate_groups, mark_ready_batch
        from rb.kds_realtime import broadcast_kds_aggregates_for_branch

        try:
            mark_ready_batch(batch=batch, changed_by=request.user)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        broadcast_kds_aggregates_for_branch(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            event='batch_ready',
        )
        return success_response(
            get_active_aggregate_groups(branch_id=branch.id),
            message='Batch marked ready',
        )


class KdsOrderBumpView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/kds/orders/<id>/bump/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        scoped_order, err = _get_kds_order_for_branch(branch, pk)
        if err:
            return err

        serializer = KdsOrderBumpSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        order = (
            Order.objects.select_for_update()
            .filter(
                pk=pk,
                branch=branch,
                service_type__in=KDS_SERVICE_TYPES,
            )
            .prefetch_related('items', 'status_logs')
            .select_related('user', 'restaurant', 'branch', 'kiosk')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        submitted_version = serializer.validated_data['version']
        if submitted_version != order.version:
            return error_response(
                'This order was just updated by someone else.',
                status=status.HTTP_409_CONFLICT,
            )

        from rb.kds_queue_service import bump_kds_order
        from rb.kds_realtime import broadcast_kds_aggregates_for_branch

        try:
            bump_kds_order(order=order, changed_by=request.user)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        broadcast_kds_aggregates_for_branch(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            event='order_bumped',
        )

        order = (
            Order.objects.prefetch_related('items', 'status_logs')
            .select_related('user', 'restaurant', 'branch', 'kiosk')
            .get(pk=order.pk)
        )
        return success_response(
            KdsQueueOrderSerializer(order).data,
            message='Ticket bumped to ready',
        )


class KdsUnavailableMenuItemsView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/kds/menu-items/unavailable/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        from rb.menu_availability_service import list_unavailable_menu_items

        return success_response(list_unavailable_menu_items(branch_id=branch.id))


class KdsMenuItemEightySixView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/kds/menu-items/<id>/eighty-six/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def post(self, request, restaurant_id, branch_id, menu_item_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        from rb.menu_availability_service import (
            serialize_menu_item_availability,
            set_menu_item_availability,
        )
        from rb.kds_realtime import broadcast_menu_item_availability_for_branch

        item, err = set_menu_item_availability(
            branch_id=branch.id,
            menu_item_id=menu_item_id,
            is_available=False,
        )
        if err:
            return error_response(err, status=status.HTTP_404_NOT_FOUND)

        payload = serialize_menu_item_availability(item)
        broadcast_menu_item_availability_for_branch(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            menu_item=payload,
            event='menu_item_eighty_six',
        )
        return success_response(payload, message=f'{item.name} marked out of stock (86)')


class KdsMenuItemRestockView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/kds/menu-items/<id>/restock/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForKds]

    def post(self, request, restaurant_id, branch_id, menu_item_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        from rb.menu_availability_service import (
            serialize_menu_item_availability,
            set_menu_item_availability,
        )
        from rb.kds_realtime import broadcast_menu_item_availability_for_branch

        item, err = set_menu_item_availability(
            branch_id=branch.id,
            menu_item_id=menu_item_id,
            is_available=True,
        )
        if err:
            return error_response(err, status=status.HTTP_404_NOT_FOUND)

        payload = serialize_menu_item_availability(item)
        broadcast_menu_item_availability_for_branch(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            menu_item=payload,
            event='menu_item_restocked',
        )
        return success_response(payload, message=f'{item.name} restocked')
