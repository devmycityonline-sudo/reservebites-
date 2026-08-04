"""POS PIN API — verify / set / revoke / logout-confirm (shared by web + mobile)."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.models import Branch, RestaurantStaff, StaffPosPin, User
from rb.pos_pin_constants import (
    POS_PIN_LOCKOUT_MINUTES,
    POS_PIN_MAX_FAILED_ATTEMPTS,
    POS_PIN_MAX_LENGTH,
    POS_PIN_MIN_LENGTH,
    POS_PIN_VERIFY_RATE,
)
from rb.pos_pin_services import (
    PosPinError,
    clear_pos_pin_unlock,
    is_pos_pin_unlocked,
    revoke_staff_pos_pin,
    set_staff_pos_pin,
    user_can_manage_pos_pins,
    verify_pos_pin,
)
from rb.rate_limit_utils import GENERIC_THROTTLE_MESSAGE, client_ip, ratelimit_by_ip
from rb.restaurant_permissions import get_owner_restaurant_or_404
from rb.utils import error_response, success_response


def _pin_policy_payload() -> dict:
    return {
        'min_length': POS_PIN_MIN_LENGTH,
        'max_length': POS_PIN_MAX_LENGTH,
        'max_failed_attempts': POS_PIN_MAX_FAILED_ATTEMPTS,
        'lockout_minutes': POS_PIN_LOCKOUT_MINUTES,
    }


def _error_with_data(message: str, status: int, data: dict | None = None):
    payload = {'success': False, 'error': message, 'message': message}
    if data:
        payload['data'] = data
    return Response(payload, status=status)


class PosPinVerifyView(APIView):
    """POST /api/pos/pin/verify/ — additional factor after normal staff/owner auth."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if ratelimit_by_ip(request, group='pos_pin_verify', rate=POS_PIN_VERIFY_RATE):
            return error_response(GENERIC_THROTTLE_MESSAGE, 429)

        user = request.user
        if user.role == User.Role.RESTAURANT_OWNER:
            return _error_with_data(
                'Owner POS sessions do not require a staff PIN.',
                400,
                {'owner_bypass': True, **_pin_policy_payload()},
            )

        if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return error_response('POS PIN verification requires a staff session.', 403)

        branch_id = request.data.get('branch_id')
        session_id = (request.data.get('session_id') or '').strip()
        pin = request.data.get('pin')
        if not branch_id:
            return error_response('branch_id is required.', 400)
        if not session_id:
            return error_response('session_id is required.', 400)

        branch = Branch.objects.select_related('restaurant').filter(pk=branch_id, is_active=True).first()
        if branch is None:
            return error_response('Branch not found.', 404)

        try:
            result = verify_pos_pin(
                staff_user=user,
                branch=branch,
                pin=pin,
                session_id=session_id,
                request=request,
                for_logout=False,
            )
        except PosPinError as exc:
            return _error_with_data(exc.message, exc.status, {'code': exc.code, **exc.extra})

        if not result.ok:
            return _error_with_data(
                result.message,
                400,
                {
                    'code': 'invalid_pin',
                    'remaining_attempts': result.remaining_attempts,
                    'locked_until': result.locked_until,
                    **_pin_policy_payload(),
                },
            )

        return success_response(
            {
                'unlocked': True,
                'branch_id': branch.id,
                'session_id': session_id,
                **_pin_policy_payload(),
            },
            message=result.message,
        )


class PosPinLogoutConfirmView(APIView):
    """POST /api/pos/logout-confirm/ — require PIN before releasing POS / staff logout."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if ratelimit_by_ip(request, group='pos_pin_logout', rate=POS_PIN_VERIFY_RATE):
            return error_response(GENERIC_THROTTLE_MESSAGE, 429)

        user = request.user
        if user.role == User.Role.RESTAURANT_OWNER:
            session_id = (request.data.get('session_id') or '').strip()
            if session_id:
                clear_pos_pin_unlock(session_id=session_id)
            return success_response({'confirmed': True, 'owner_bypass': True}, message='Logout confirmed.')

        if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return error_response('POS logout confirmation requires a staff session.', 403)

        branch_id = request.data.get('branch_id')
        session_id = (request.data.get('session_id') or '').strip()
        pin = request.data.get('pin')
        if not branch_id or not session_id:
            return error_response('branch_id and session_id are required.', 400)

        branch = Branch.objects.select_related('restaurant').filter(pk=branch_id, is_active=True).first()
        if branch is None:
            return error_response('Branch not found.', 404)

        try:
            result = verify_pos_pin(
                staff_user=user,
                branch=branch,
                pin=pin,
                session_id=session_id,
                request=request,
                for_logout=True,
            )
        except PosPinError as exc:
            return _error_with_data(exc.message, exc.status, {'code': exc.code})

        if not result.ok:
            return _error_with_data(
                result.message,
                400,
                {
                    'code': 'invalid_pin',
                    'remaining_attempts': result.remaining_attempts,
                    'locked_until': result.locked_until,
                    **_pin_policy_payload(),
                },
            )

        return success_response(
            {'confirmed': True, 'branch_id': branch.id, 'session_id': session_id},
            message=result.message,
        )


class PosPinStatusView(APIView):
    """GET /api/pos/pin/status/?branch_id=&session_id= — whether current session is unlocked."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from rb.pos_pin_constants import POS_PIN_IDLE_RELOCK_SECONDS

        user = request.user
        branch_id = request.query_params.get('branch_id')
        session_id = (request.query_params.get('session_id') or '').strip()
        if not branch_id:
            return error_response('branch_id is required.', 400)

        if user.role == User.Role.RESTAURANT_OWNER:
            return success_response(
                {
                    'requires_pin': False,
                    'unlocked': True,
                    'has_pin': False,
                    'owner_bypass': True,
                    'idle_relock_seconds': POS_PIN_IDLE_RELOCK_SECONDS,
                    **_pin_policy_payload(),
                }
            )

        branch = Branch.objects.filter(pk=branch_id, is_active=True).first()
        if branch is None:
            return error_response('Branch not found.', 404)

        has_pin = StaffPosPin.objects.filter(staff_user_id=user.id, branch_id=branch.id).exists()
        unlocked = bool(
            session_id
            and is_pos_pin_unlocked(
                session_id=session_id,
                staff_user_id=user.id,
                branch_id=branch.id,
            )
        )
        return success_response(
            {
                'requires_pin': True,
                'has_pin': has_pin,
                'unlocked': unlocked,
                'owner_bypass': False,
                'idle_relock_seconds': POS_PIN_IDLE_RELOCK_SECONDS,
                **_pin_policy_payload(),
            }
        )


class PosPinLockView(APIView):
    """POST /api/pos/pin/lock/ — clear unlock after inactivity (or manual lock). Requires auth."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role == User.Role.RESTAURANT_OWNER:
            return success_response({'locked': True, 'owner_bypass': True})

        if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return error_response('POS PIN lock requires a staff session.', 403)

        session_id = (request.data.get('session_id') or '').strip()
        if not session_id:
            return error_response('session_id is required.', 400)

        clear_pos_pin_unlock(session_id=session_id)
        return success_response({'locked': True, 'session_id': session_id}, message='POS locked.')


class StaffPosPinManageView(APIView):
    """POST/DELETE /api/restaurants/my/<restaurant_id>/staff/<pk>/pos-pin/"""

    permission_classes = [IsAuthenticated]

    def _load(self, request, restaurant_id, pk):
        if not user_can_manage_pos_pins(request.user, restaurant_id):
            return None, None, error_response('Only owners and managers can manage POS PINs.', 403)

        if request.user.role == User.Role.RESTAURANT_OWNER:
            restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        else:
            from rb.models import Restaurant

            restaurant = Restaurant.objects.filter(pk=restaurant_id).first()
            if restaurant is None:
                return None, None, error_response('Restaurant not found.', 404)

        staff = (
            RestaurantStaff.objects.select_related('user', 'branch', 'restaurant')
            .filter(pk=pk, restaurant_id=restaurant.id)
            .first()
        )
        if staff is None:
            return None, None, error_response('Staff member not found.', 404)
        return restaurant, staff, None

    def post(self, request, restaurant_id, pk):
        restaurant, staff, err = self._load(request, restaurant_id, pk)
        if err is not None:
            return err

        branch_id = request.data.get('branch_id') or staff.branch_id
        if not branch_id:
            return error_response('branch_id is required for this staff member.', 400)
        branch = Branch.objects.filter(pk=branch_id, restaurant_id=restaurant.id, is_active=True).first()
        if branch is None:
            return error_response('Invalid branch.', 400)

        existing = StaffPosPin.objects.filter(staff_user_id=staff.user_id, branch_id=branch.id).exists()
        try:
            set_staff_pos_pin(
                staff_profile=staff,
                branch=branch,
                raw_pin=request.data.get('pin'),
                actor=request.user,
                ip_address=client_ip(request),
                is_reset=existing,
            )
        except PosPinError as exc:
            return error_response(exc.message, exc.status)

        return success_response(
            {
                'has_pos_pin': True,
                'staff_id': staff.id,
                'branch_id': branch.id,
            },
            message='POS PIN saved.',
        )

    def delete(self, request, restaurant_id, pk):
        restaurant, staff, err = self._load(request, restaurant_id, pk)
        if err is not None:
            return err

        branch_id = request.query_params.get('branch_id') or request.data.get('branch_id') or staff.branch_id
        if not branch_id:
            return error_response('branch_id is required.', 400)
        branch = Branch.objects.filter(pk=branch_id, restaurant_id=restaurant.id).first()
        if branch is None:
            return error_response('Invalid branch.', 400)

        revoked = revoke_staff_pos_pin(
            staff_profile=staff,
            branch=branch,
            actor=request.user,
            ip_address=client_ip(request),
        )
        return success_response(
            {'has_pos_pin': False, 'staff_id': staff.id, 'branch_id': branch.id, 'revoked': revoked},
            message='POS PIN revoked.' if revoked else 'No POS PIN was set.',
        )
