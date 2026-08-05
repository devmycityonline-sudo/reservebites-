from django.db import models
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, RestaurantStaff, User
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_restaurant_or_404
from rb.saas_billing_services import restaurant_saas_live_ops_allowed
from rb.saas_device_entitlements import (
    active_device_session_count,
    build_restaurant_device_usage,
    deactivate_kiosk_device,
    get_branch_device_total,
    is_device_addon_code,
    new_device_session_id,
    release_device_session,
    session_metadata_for_user,
    try_acquire_device_session,
)
from rb.utils import error_response, success_list_response, success_response


class PosSessionAcquireView(APIView):
    """POST /api/pos/session/acquire/ — reserve POS slot for owner or staff."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        branch_id = request.data.get('branch_id')
        if not branch_id:
            return error_response('branch_id is required.', 400)

        branch = Branch.objects.select_related('restaurant').filter(pk=branch_id, is_active=True).first()
        if branch is None:
            return error_response('Branch not found.', 404)

        if not restaurant_saas_live_ops_allowed(branch.restaurant):
            return error_response(
                'Live Orders, POS, and KDS require an active subscription.',
                403,
            )

        user = request.user
        restaurant = branch.restaurant
        if user.role == User.Role.RESTAURANT_OWNER:
            if restaurant.owner_id != user.id:
                return error_response('You do not have access to this branch.', 403)
            role = 'owner'
        elif user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            staff = (
                RestaurantStaff.objects.filter(
                    user=user,
                    restaurant_id=restaurant.id,
                    is_active=True,
                )
                .filter(models.Q(branch_id=branch.id) | models.Q(branch__isnull=True))
                .first()
            )
            if staff is None or not staff.get_permissions().get('pos'):
                return error_response('You do not have POS permission for this branch.', 403)
            role = 'staff'
        else:
            return error_response('POS access requires staff or owner role.', 403)

        session_id = (request.data.get('session_id') or '').strip()
        refresh_token = (request.data.get('refresh') or '').strip()
        if not session_id and refresh_token:
            try:
                session_id = str(RefreshToken(refresh_token)['jti'])
            except Exception:
                pass
        if not session_id:
            session_id = new_device_session_id()

        allowed = get_branch_device_total(branch, 'pos')
        ok, err = try_acquire_device_session(
            branch.id,
            'pos',
            session_id,
            allowed,
            metadata=session_metadata_for_user(user, role=role),
        )
        if not ok:
            return error_response(err or 'POS is at capacity for this branch.', 403)

        return success_response(
            {
                'session_id': session_id,
                'branch_id': branch.id,
                'capacity': allowed,
                'in_use': active_device_session_count(branch.id, 'pos'),
            },
            message='POS session acquired.',
        )


class PosSessionReleaseView(APIView):
    """POST /api/pos/session/release/ — release POS slot on logout."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        branch_id = request.data.get('branch_id')
        session_id = (request.data.get('session_id') or '').strip()
        refresh_token = (request.data.get('refresh') or '').strip()
        if not session_id and refresh_token:
            try:
                session_id = str(RefreshToken(refresh_token)['jti'])
            except Exception:
                pass
        if not branch_id or not session_id:
            return error_response('branch_id and session_id (or refresh) are required.', 400)
        release_device_session(int(branch_id), 'pos', session_id)
        return success_response({'released': True}, message='POS session released.')


class OwnerDeviceUsageView(APIView):
    """GET /api/restaurants/my/<restaurant_id>/device-usage/"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        return success_list_response(build_restaurant_device_usage(restaurant))


class OwnerReleaseDeviceSessionView(APIView):
    """POST /api/restaurants/my/<restaurant_id>/device-usage/release/

    POS/KDS: free a concurrent cache session.
    Kiosk: deactivate a registered device (frees an entitled slot).
    """

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        branch_id = request.data.get('branch_id')
        device_code = (request.data.get('device_code') or '').strip().lower()
        session_id = (request.data.get('session_id') or '').strip()

        if not branch_id or not device_code or not session_id:
            return error_response('branch_id, device_code, and session_id are required.', 400)
        if device_code not in ('pos', 'kds', 'kiosk'):
            return error_response('device_code must be pos, kds, or kiosk.', 400)
        if not is_device_addon_code(device_code):
            return error_response('Invalid device type.', 400)

        branch = restaurant.branches.filter(pk=branch_id).first()
        if branch is None:
            return error_response('Branch not found.', 404)

        if device_code == 'kiosk':
            ok, err = deactivate_kiosk_device(branch, session_id)
            if not ok:
                return error_response(err or 'Could not deactivate kiosk.', 404)
            return success_response(
                {'released': True, 'session_id': session_id, 'device_code': 'kiosk'},
                message='Kiosk deactivated. That slot is free for another device.',
            )

        release_device_session(int(branch_id), device_code, session_id)
        return success_response(
            {'released': True, 'session_id': session_id, 'device_code': device_code},
            message='Session released. The device can reconnect if a slot is available.',
        )
