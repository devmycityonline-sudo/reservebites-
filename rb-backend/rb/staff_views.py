from django.db import IntegrityError
from django.db.models import Q
import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.models import Branch, RestaurantStaff
from rb.order_models import Order
from rb.restaurant_permissions import (
    IsBranchStaffOrOwnerForOrders,
    IsOwnerOfRestaurant,
    get_branch_for_user,
    get_owner_restaurant_or_404,
)
from rb.saas_billing_guards import RequiresRestaurantSaasWrite
from rb.restaurant_serializers import OwnerBranchSerializer
from rb.staff_dashboard import build_staff_dashboard_payload
from rb.staff_permissions import IsStaffMember
from rb.staff_serializers import StaffCreateSerializer, StaffDetailSerializer, StaffUpdateSerializer
from rb.takeaway_serializers import TakeawayOrderSerializer
from rb.utils import error_response, success_list_response, success_response, validation_error_response

logger = logging.getLogger(__name__)


class RestaurantStaffListCreateView(APIView):
    """GET/POST /api/restaurants/my/<restaurant_id>/staff/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant, RequiresRestaurantSaasWrite]

    def get(self, request, restaurant_id):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff_qs = (
            RestaurantStaff.objects.filter(restaurant_id=restaurant_id)
            .select_related('user', 'branch')
            .order_by('-joined_at')
        )
        return success_list_response(StaffDetailSerializer(staff_qs, many=True).data)

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = StaffCreateSerializer(
            data=request.data,
            context={'restaurant': restaurant, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            staff = serializer.save()
        except IntegrityError as e:
            logger.error('Staff create IntegrityError: %s', e)
            return Response(
                {
                    'success': False,
                    'message': (
                        'Could not create staff — a user with this email or username already exists.'
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return success_response(
            StaffDetailSerializer(staff).data,
            message='Staff member created successfully',
            status=status.HTTP_201_CREATED,
        )


class RestaurantStaffDetailView(APIView):
    """GET/PATCH/DELETE /api/restaurants/my/<restaurant_id>/staff/<pk>/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant, RequiresRestaurantSaasWrite]

    def _get_staff(self, request, restaurant_id, pk):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff = (
            RestaurantStaff.objects.filter(pk=pk, restaurant_id=restaurant_id)
            .select_related('user', 'branch')
            .first()
        )
        if staff is None:
            return None
        return staff

    def get(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(StaffDetailSerializer(staff).data)

    def patch(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = StaffUpdateSerializer(staff, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        staff = serializer.save()
        staff.refresh_from_db()
        return success_response(
            StaffDetailSerializer(staff).data,
            message='Staff member updated',
        )

    def delete(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        staff.is_active = False
        staff.user.is_active = False
        staff.save(update_fields=['is_active', 'updated_at'])
        staff.user.save(update_fields=['is_active'])
        return success_response(None, message='Staff member deactivated')


class RestaurantStaffResetPasswordView(APIView):
    """POST /api/restaurants/my/<restaurant_id>/staff/<pk>/reset-password/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant, RequiresRestaurantSaasWrite]

    def post(self, request, restaurant_id, pk):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff = (
            RestaurantStaff.objects.filter(pk=pk, restaurant_id=restaurant_id)
            .select_related('user')
            .first()
        )
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)

        new_password = request.data.get('new_password', '').strip()
        from rest_framework import serializers as drf_serializers

        from rb.staff_password_validation import validate_staff_password_strength

        try:
            new_password = validate_staff_password_strength(new_password)
        except drf_serializers.ValidationError as exc:
            detail = exc.detail
            if isinstance(detail, (list, tuple)) and detail:
                detail = detail[0]
            return error_response(str(detail), 400)

        staff.user.set_password(new_password)
        staff.user.save(update_fields=['password'])
        return success_response(None, message='Password updated')


class StaffBranchListView(APIView):
    """GET /api/staff/branches/ — active branches for the logged-in staff member's restaurant."""

    permission_classes = [IsAuthenticated, IsStaffMember]

    def get(self, request):
        staff = (
            RestaurantStaff.objects.filter(user=request.user, is_active=True)
            .select_related('restaurant')
            .first()
        )
        if staff is None:
            return error_response('Staff access required.', status=status.HTTP_403_FORBIDDEN)

        branches = Branch.objects.filter(
            restaurant_id=staff.restaurant_id,
            is_active=True,
        ).order_by('-is_primary', 'name')
        if staff.branch_id is not None:
            branches = branches.filter(id=staff.branch_id)

        return success_list_response(OwnerBranchSerializer(branches, many=True).data)


class StaffDashboardView(APIView):
    """GET /api/staff/dashboard/ — staff home page: profile, branch, allowed modules."""

    permission_classes = [IsAuthenticated, IsStaffMember]

    def get(self, request):
        branch_id = request.query_params.get('branch_id')
        parsed_branch_id = None
        if branch_id not in (None, ''):
            try:
                parsed_branch_id = int(branch_id)
            except (TypeError, ValueError):
                return error_response('Invalid branch_id.', status.HTTP_400_BAD_REQUEST)

        payload = build_staff_dashboard_payload(request.user, branch_id=parsed_branch_id)
        if payload is None:
            return error_response('Staff access required.', status=status.HTTP_403_FORBIDDEN)
        if parsed_branch_id is not None and payload['branch'] is None:
            return error_response('You do not have access to this branch.', status.HTTP_403_FORBIDDEN)

        return success_response(payload)


class StaffSaasAccessView(APIView):
    """GET /api/staff/saas-access/ — lightweight live-ops / plan status for staff guards."""

    permission_classes = [IsAuthenticated, IsStaffMember]

    def get(self, request):
        staff = (
            RestaurantStaff.objects.filter(user=request.user, is_active=True)
            .select_related('restaurant')
            .first()
        )
        if staff is None or not staff.restaurant.is_active:
            return error_response('Staff access required.', status=status.HTTP_403_FORBIDDEN)

        from rb.saas_billing_services import get_subscription_access_payload

        branch = staff.branch if staff.branch_id else None
        branch_id = request.query_params.get('branch_id')
        if branch_id:
            from rb.models import Branch
            from rb.restaurant_permissions import user_has_branch_access

            if user_has_branch_access(request.user, staff.restaurant_id, int(branch_id)):
                branch = Branch.objects.filter(
                    id=branch_id, restaurant_id=staff.restaurant_id, is_active=True
                ).first()

        access = get_subscription_access_payload(staff.restaurant, branch=branch)
        return success_response(
            {
                'live_ops_allowed': access.get('live_ops_allowed', False),
                'access': access,
                'features': access.get('features') or {},
            }
        )


class StaffRealtimePingView(APIView):
    """
    POST /api/staff/realtime/ping/

    Dev helper: push a staff.ping event to the caller's personal WS room.
    Stage 1 UI was removed in Stage 3; endpoint kept for optional manual debugging.
    """

    permission_classes = [IsAuthenticated, IsStaffMember]

    def post(self, request):
        from django.utils import timezone

        from rb.staff_realtime import notify_staff_user

        payload = {
            'type': 'staff.ping',
            'message': 'Staff realtime ping (Stage 1 test)',
            'sent_at': timezone.now().isoformat(),
            'user_id': request.user.id,
        }
        sent = notify_staff_user(request.user.id, payload)
        return success_response(
            {'delivered_to_channel_layer': sent, 'payload': payload},
            message='Ping sent to your staff WebSocket room',
        )


class BranchStaffOrdersListView(APIView):
    """GET /api/restaurants/my/<restaurant_id>/branches/<branch_id>/staff-orders/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForOrders]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        qs = (
            Order.objects.filter(branch=branch)
            .select_related('user', 'restaurant', 'branch')
            .prefetch_related('items')
            .order_by('-created_at')
        )

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        if service_type := (request.query_params.get('service_type') or '').strip():
            qs = qs.filter(service_type=service_type)

        active_raw = (request.query_params.get('active') or '').strip().lower()
        if active_raw in {'1', 'true', 'yes'}:
            qs = (
                qs.exclude(
                    status__in={
                        Order.Status.CANCELLED,
                        Order.Status.COMPLETED,
                        Order.Status.REJECTED,
                    }
                )
                .exclude(payment_status=Order.PaymentStatus.PAID)
                .filter(is_held=False)
            )

        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(user__username__icontains=search)
            )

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
