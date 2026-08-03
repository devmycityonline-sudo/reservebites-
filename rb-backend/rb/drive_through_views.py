import logging
from datetime import timedelta

from django.db import IntegrityError
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

from rb.drive_through_serializers import (
    DriveThroughOrderCreateSerializer,
    DriveThroughOrderSerializer,
    DriveThroughQueueOrderSerializer,
    DriveThroughSettingsSerializer,
    PublicDriveThroughOptionsSerializer,
)
from rb.drive_through_services import (
    compact_queue_positions,
    get_drive_through_settings,
    get_queue_status_for_order,
    normalize_pickup_slots,
    notify_drive_through_customer_arrived,
    notify_drive_through_ready,
    sync_queue_status_from_order,
)
from rb.models import Branch
from rb.order_models import DriveThroughQueue, Order

from rb.restaurant_permissions import (
    IsBranchOwner,
    IsBranchStaffOrOwnerForTakeaway,
    get_branch_for_user,
    get_owner_branch_or_404,
)
from rb.takeaway_services import log_order_status_change, validate_takeaway_status_transition

from rb.restaurant_permissions import IsBranchOwner, IsBranchStaffOrOwner, get_branch_for_user, get_owner_branch_or_404
from rb.takeaway_services import log_order_status_change, validate_takeaway_status_transition, TERMINAL_STATUSES

from rb.utils import error_response, success_response, validation_error_response

QUEUE_ACTION_MAP = {
    'accept': (Order.Status.CONFIRMED, DriveThroughQueue.Status.WAITING),
    'preparing': (Order.Status.PREPARING, DriveThroughQueue.Status.PREPARING),
    'ready': (Order.Status.READY, DriveThroughQueue.Status.READY),
    'at_window': (Order.Status.READY_FOR_PICKUP, DriveThroughQueue.Status.AT_WINDOW),
    'collected': (Order.Status.PICKED_UP, DriveThroughQueue.Status.COLLECTED),
    'reject': (Order.Status.REJECTED, None),
}


class DriveThroughSettingsView(APIView):
    """GET/PATCH/POST /api/restaurants/my/<rid>/branches/<bid>/drive-through/settings/"""

    permission_classes = [IsAuthenticated, IsBranchOwner]

    def get(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        settings_obj = get_drive_through_settings(branch)
        return success_response(DriveThroughSettingsSerializer(settings_obj).data)

    def patch(self, request, restaurant_id, branch_id):
        return self._save(request, restaurant_id, branch_id, partial=True)

    def post(self, request, restaurant_id, branch_id):
        return self._save(request, restaurant_id, branch_id, partial=True)

    def _save(self, request, restaurant_id, branch_id, partial):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        settings_obj = get_drive_through_settings(branch)
        serializer = DriveThroughSettingsSerializer(
            settings_obj,
            data=request.data,
            partial=partial,
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        settings_obj = serializer.save()
        return success_response(
            DriveThroughSettingsSerializer(settings_obj).data,
            message='Drive-through settings updated',
        )


class PublicDriveThroughOptionsView(APIView):
    """GET /api/branches/<branch_id>/drive-through/options/ — public."""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        branch = (
            Branch.objects.select_related('restaurant')
            .filter(pk=branch_id, is_active=True, is_warehouse=False)
            .first()
        )
        if branch is None:
            return error_response('Branch not found.', status=status.HTTP_404_NOT_FOUND)

        settings_obj = get_drive_through_settings(branch)
        slots = normalize_pickup_slots(settings_obj.pickup_time_slots)
        if not settings_obj.is_enabled or (not settings_obj.allow_asap and not slots):
            return success_response(
                {
                    'is_enabled': False,
                    'allow_asap': settings_obj.allow_asap,
                    'asap_label': '',
                    'asap_prep_minutes': settings_obj.asap_prep_minutes,
                    'pickup_slots': [],
                    'lane_fee': settings_obj.lane_fee,
                    'platform_fee': settings_obj.platform_fee,
                    'preparation_note': settings_obj.preparation_note,
                    'min_pickup_minutes': settings_obj.min_pickup_minutes,
                    'max_pickup_minutes': settings_obj.max_pickup_minutes,
                }
            )

        return success_response(PublicDriveThroughOptionsSerializer.from_settings(settings_obj))


class PublicDriveThroughQueueStatusView(APIView):
    """GET /api/branches/<branch_id>/drive-through/queue-status/?order_number="""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        order_number = request.query_params.get('order_number', '').strip()
        if not order_number:
            return error_response('order_number is required.', status=status.HTTP_400_BAD_REQUEST)

        branch = Branch.objects.filter(pk=branch_id, is_active=True, is_warehouse=False).first()
        if not branch:
            return error_response('Branch not found.', status=status.HTTP_404_NOT_FOUND)

        data = get_queue_status_for_order(branch, order_number)
        if not data:
            return error_response('Queue entry not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(data)


class CustomerImHereView(APIView):
    """POST /api/orders/<order_number>/im-here/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, order_number):
        order = Order.objects.filter(
            order_number=order_number,
            user=request.user,
            service_type=Order.ServiceType.DRIVE_THROUGH,
        ).select_related('queue_entry').first()
        if not order:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        entry = getattr(order, 'queue_entry', None)
        if not entry:
            return error_response('Queue entry not found.', status=status.HTTP_404_NOT_FOUND)

        entry.arrived = True
        entry.arrived_at = timezone.now()
        if entry.status == DriveThroughQueue.Status.READY:
            entry.status = DriveThroughQueue.Status.AT_WINDOW
        entry.save(update_fields=['arrived', 'arrived_at', 'status', 'updated_at'])
        notify_drive_through_customer_arrived(order)
        return success_response(
            {
                'arrived': True,
                'queue_status': entry.status,
                'queue_position': entry.queue_position,
            },
            message="We've notified the restaurant that you've arrived.",
        )


class CreateDriveThroughOrderView(APIView):
    """POST /api/orders/drive-through/"""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = DriveThroughOrderCreateSerializer(
            data=request.data,
            context={'request': request},
        )
        if not serializer.is_valid():
            errors = serializer.errors
            if 'unavailable_items' in errors:
                return validation_error_response(
                    errors,
                    message='Some items are no longer available.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return validation_error_response(errors)
        try:
            order = serializer.save()
        except IntegrityError as exc:
            logger.error('Drive-through order create IntegrityError: %s', exc)
            return error_response(
                'Could not place order. Please try again.',
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            logger.error('Drive-through order create failed: %s', exc, exc_info=True)
            return error_response(
                'Something went wrong. Please try again.',
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return success_response(
            DriveThroughOrderSerializer(order).data,
            message='Drive-through order placed successfully',
            status=status.HTTP_201_CREATED,
        )


class OwnerDriveThroughQueueView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/drive-through/queue/

    Optional ``?queue=completed`` returns today's collected/cancelled lane
    orders (for Owner Live Orders Completed tab) instead of the active queue.
    """

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)

        if request.query_params.get('queue') == 'completed':
            # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
            from rb.business_timezone import business_localdate, filter_on_business_date

            today = business_localdate()
            entries = filter_on_business_date(
                DriveThroughQueue.objects.filter(branch=branch)
                .filter(
                    Q(status__in=[
                        DriveThroughQueue.Status.COLLECTED,
                        DriveThroughQueue.Status.CANCELLED,
                    ])
                    | Q(order__status__in=TERMINAL_STATUSES)
                ),
                'order__created_at',
                today,
            ).select_related(
                'order',
                'order__user',
                'order__restaurant',
                'order__branch',
            ).prefetch_related('order__items').order_by('-updated_at')[:100]
            orders = [entry.order for entry in entries]
            return success_response(DriveThroughQueueOrderSerializer(orders, many=True).data)

        entries = (
            DriveThroughQueue.objects.filter(branch=branch)
            .exclude(status=DriveThroughQueue.Status.COLLECTED)
            .exclude(order__status__in=TERMINAL_STATUSES)
            .select_related('order', 'order__user')
            .prefetch_related('order__items')
            .order_by('queue_position')
        )
        orders = [entry.order for entry in entries]
        return success_response(DriveThroughQueueOrderSerializer(orders, many=True).data)


class OwnerDriveThroughQueueActionView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/drive-through/queue/<order_id>/action/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTakeaway]

    def post(self, request, restaurant_id, branch_id, order_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        action = request.data.get('action', '').strip().lower()
        if action not in QUEUE_ACTION_MAP:
            return error_response('Invalid action.', status=status.HTTP_400_BAD_REQUEST)

        order = (
            Order.objects.filter(
                pk=order_id,
                branch=branch,
                service_type=Order.ServiceType.DRIVE_THROUGH,
            )
            .select_related('queue_entry')
            .first()
        )
        if not order:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        new_status, queue_status = QUEUE_ACTION_MAP[action]
        if action == 'reject':
            reason = request.data.get('rejection_reason', '').strip()
            if not reason:
                return error_response('Rejection reason is required.', status=status.HTTP_400_BAD_REQUEST)
            old_status = order.status
            order.status = Order.Status.REJECTED
            order.rejection_reason = reason
            order.save(update_fields=['status', 'rejection_reason', 'updated_at'])
            log_order_status_change(order, old_status, order.status, changed_by=request.user)
            if hasattr(order, 'queue_entry'):
                sync_queue_status_from_order(order, DriveThroughQueue.Status.COLLECTED)
            return success_response(DriveThroughQueueOrderSerializer(order).data)

        if not validate_takeaway_status_transition(order.status, new_status):
            return error_response(
                f"Cannot move order from '{order.status}' to '{new_status}'.",
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_status = order.status
        order.status = new_status
        update_fields = ['status', 'updated_at']

        if action == 'accept':
            settings_obj = get_drive_through_settings(branch)
            raw_prep = request.data.get('prep_minutes')
            if raw_prep is None or raw_prep == '':
                return error_response(
                    'prep_minutes is required when accepting an order.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                prep_minutes = int(raw_prep)
            except (TypeError, ValueError):
                return error_response(
                    'prep_minutes must be a valid integer.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if prep_minutes < 1:
                return error_response(
                    'prep_minutes must be at least 1.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            ready_at = timezone.now() + timedelta(minutes=prep_minutes)
            order.estimated_ready_at = ready_at
            update_fields.append('estimated_ready_at')
            entry = getattr(order, 'queue_entry', None)
            if entry:
                entry.estimated_ready_at = ready_at
                entry.save(update_fields=['estimated_ready_at', 'updated_at'])

        order.save(update_fields=update_fields)
        log_order_status_change(order, old_status, new_status, changed_by=request.user)

        if action == 'accept':
            from rb.kds_aggregation_service import on_order_became_eligible_for_aggregation
            from rb.kds_realtime import broadcast_kds_aggregates_for_branch

            on_order_became_eligible_for_aggregation(order)
            broadcast_kds_aggregates_for_branch(
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                event='order_accepted',
            )

        if action == 'reject':
            from rb.kds_realtime import broadcast_kds_aggregates_for_branch

            broadcast_kds_aggregates_for_branch(
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                event='order_removed',
            )

        if queue_status:
            sync_queue_status_from_order(order, queue_status)

        if action == 'ready':
            notify_drive_through_ready(order)

        if action == 'collected':
            picked_up_old_status = order.status
            order.picked_up_at = timezone.now()
            order.status = Order.Status.PICKED_UP
            order.save(update_fields=['picked_up_at', 'status', 'updated_at'])
            log_order_status_change(
                order,
                picked_up_old_status,
                order.status,
                changed_by=request.user,
            )
            compact_queue_positions(branch)

        order = Order.objects.filter(pk=order.pk).select_related('queue_entry', 'user').prefetch_related('items').first()
        return success_response(DriveThroughQueueOrderSerializer(order).data)
