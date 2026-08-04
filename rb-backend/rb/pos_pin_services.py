"""Shared POS PIN set / verify / revoke logic (web + mobile use the same path)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from rb.models import Branch, RestaurantStaff, StaffPosPin, StaffPosPinAuditLog, User
from rb.pos_pin_constants import (
    POS_PIN_LOCKOUT_MINUTES,
    POS_PIN_MAX_FAILED_ATTEMPTS,
    POS_PIN_MAX_LENGTH,
    POS_PIN_MIN_LENGTH,
    POS_PIN_UNLOCK_TTL_SECONDS,
)
from rb.rate_limit_utils import client_ip


class PosPinError(Exception):
    def __init__(self, message: str, *, code: str = 'pin_error', status: int = 400, extra: dict | None = None):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status
        self.extra = extra or {}


def normalize_pos_pin(raw: str | None) -> str:
    pin = (raw or '').strip()
    if not pin.isdigit():
        raise PosPinError('PIN must be numeric digits only.', code='invalid_pin_format')
    if not (POS_PIN_MIN_LENGTH <= len(pin) <= POS_PIN_MAX_LENGTH):
        raise PosPinError(
            f'PIN must be {POS_PIN_MIN_LENGTH}–{POS_PIN_MAX_LENGTH} digits.',
            code='invalid_pin_format',
        )
    return pin


def _unlock_cache_key(session_id: str) -> str:
    return f'pos_pin_unlock:{session_id}'


def write_pos_pin_audit(
    *,
    action: str,
    staff_user: User,
    branch: Branch,
    actor: User | None = None,
    ip_address: str | None = None,
    metadata: dict | None = None,
) -> None:
    # Never put plaintext PIN in metadata.
    safe_meta = dict(metadata or {})
    for key in ('pin', 'pos_pin', 'password', 'new_pin', 'old_pin'):
        safe_meta.pop(key, None)
    StaffPosPinAuditLog.objects.create(
        action=action,
        staff_user=staff_user,
        branch=branch,
        restaurant_id=branch.restaurant_id,
        actor=actor,
        ip_address=ip_address or None,
        metadata=safe_meta,
    )


def get_staff_profile_for_branch(user: User, branch: Branch) -> RestaurantStaff | None:
    from django.db.models import Q

    return (
        RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=branch.restaurant_id,
            is_active=True,
        )
        .filter(Q(branch_id=branch.id) | Q(branch__isnull=True))
        .select_related('user', 'branch', 'restaurant')
        .first()
    )


def user_can_manage_pos_pins(user: User, restaurant_id: int) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.role == User.Role.RESTAURANT_OWNER:
        from rb.models import Restaurant

        return Restaurant.objects.filter(id=restaurant_id, owner_id=user.id).exists()
    if user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        staff = RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=restaurant_id,
            is_active=True,
        ).first()
        if staff is None:
            return False
        if staff.role == RestaurantStaff.StaffRole.MANAGER:
            return True
        # Manager preset often keeps role=staff but enables broad permissions.
        perms = staff.get_permissions()
        return bool(perms.get('pos') and perms.get('menu') and perms.get('orders'))
    return False


def set_staff_pos_pin(
    *,
    staff_profile: RestaurantStaff,
    branch: Branch,
    raw_pin: str,
    actor: User,
    ip_address: str | None = None,
    is_reset: bool = False,
) -> StaffPosPin:
    if staff_profile.restaurant_id != branch.restaurant_id:
        raise PosPinError('Branch does not belong to this staff member\'s restaurant.', status=400)
    if staff_profile.branch_id and staff_profile.branch_id != branch.id:
        raise PosPinError('PIN branch must match the staff member\'s assigned branch.', status=400)
    if not staff_profile.get_permissions().get('pos'):
        raise PosPinError('Staff member does not have POS permission.', status=400)

    pin = normalize_pos_pin(raw_pin)
    existing = StaffPosPin.objects.filter(staff_user_id=staff_profile.user_id, branch_id=branch.id).first()
    with transaction.atomic():
        if existing:
            existing.pin_hash = make_password(pin)
            existing.set_by = actor
            existing.failed_attempts = 0
            existing.locked_until = None
            existing.save(
                update_fields=['pin_hash', 'set_by', 'failed_attempts', 'locked_until', 'updated_at'],
            )
            record = existing
            action = StaffPosPinAuditLog.Action.RESET if is_reset else StaffPosPinAuditLog.Action.SET
        else:
            record = StaffPosPin.objects.create(
                staff_user=staff_profile.user,
                branch=branch,
                restaurant_id=branch.restaurant_id,
                pin_hash=make_password(pin),
                set_by=actor,
            )
            action = StaffPosPinAuditLog.Action.SET
        write_pos_pin_audit(
            action=action,
            staff_user=staff_profile.user,
            branch=branch,
            actor=actor,
            ip_address=ip_address,
            metadata={'staff_profile_id': staff_profile.id},
        )
    return record


def revoke_staff_pos_pin(
    *,
    staff_profile: RestaurantStaff,
    branch: Branch,
    actor: User,
    ip_address: str | None = None,
) -> bool:
    deleted, _ = StaffPosPin.objects.filter(
        staff_user_id=staff_profile.user_id,
        branch_id=branch.id,
    ).delete()
    if deleted:
        write_pos_pin_audit(
            action=StaffPosPinAuditLog.Action.REVOKE,
            staff_user=staff_profile.user,
            branch=branch,
            actor=actor,
            ip_address=ip_address,
            metadata={'staff_profile_id': staff_profile.id},
        )
    return bool(deleted)


@dataclass
class PosPinVerifyResult:
    ok: bool
    message: str
    remaining_attempts: int | None = None
    locked_until: str | None = None
    unlocked: bool = False


def grant_pos_pin_unlock(*, session_id: str, staff_user_id: int, branch_id: int) -> None:
    cache.set(
        _unlock_cache_key(session_id),
        {
            'staff_user_id': staff_user_id,
            'branch_id': branch_id,
            'unlocked_at': timezone.now().isoformat(),
        },
        timeout=POS_PIN_UNLOCK_TTL_SECONDS,
    )


def clear_pos_pin_unlock(*, session_id: str) -> None:
    cache.delete(_unlock_cache_key(session_id))


def is_pos_pin_unlocked(*, session_id: str, staff_user_id: int, branch_id: int) -> bool:
    data = cache.get(_unlock_cache_key(session_id))
    if not isinstance(data, dict):
        return False
    return (
        int(data.get('staff_user_id') or 0) == int(staff_user_id)
        and int(data.get('branch_id') or 0) == int(branch_id)
    )


def verify_pos_pin(
    *,
    staff_user: User,
    branch: Branch,
    pin: str,
    session_id: str,
    request=None,
    for_logout: bool = False,
) -> PosPinVerifyResult:
    """
    Shared PIN verification for web and mobile.

    Requires an authenticated staff_user (caller must already enforce JWT).
    On success, marks the device session as PIN-unlocked (or confirms logout).
    """
    if not session_id:
        raise PosPinError('POS device session is required.', code='session_required', status=400)

    staff = get_staff_profile_for_branch(staff_user, branch)
    if staff is None or not staff.get_permissions().get('pos'):
        raise PosPinError('POS access is not available for this account.', code='forbidden', status=403)

    ip = client_ip(request) if request is not None else None
    record = StaffPosPin.objects.filter(staff_user_id=staff_user.id, branch_id=branch.id).first()
    if record is None:
        raise PosPinError(
            'No POS PIN has been assigned. Ask your manager to set one.',
            code='pin_not_set',
            status=403,
        )

    now = timezone.now()
    if record.locked_until and record.locked_until > now:
        write_pos_pin_audit(
            action=StaffPosPinAuditLog.Action.VERIFY_FAILED,
            staff_user=staff_user,
            branch=branch,
            actor=staff_user,
            ip_address=ip,
            metadata={'reason': 'locked', 'for_logout': for_logout},
        )
        return PosPinVerifyResult(
            ok=False,
            message='Too many failed attempts. POS PIN is temporarily locked.',
            remaining_attempts=0,
            locked_until=record.locked_until.isoformat(),
        )

    try:
        candidate = normalize_pos_pin(pin)
    except PosPinError as exc:
        return PosPinVerifyResult(ok=False, message=exc.message, remaining_attempts=None)

    # Constant-time comparison via Django's check_password (same as password / manager PIN).
    if not check_password(candidate, record.pin_hash):
        record.failed_attempts = int(record.failed_attempts or 0) + 1
        locked_until = None
        if record.failed_attempts >= POS_PIN_MAX_FAILED_ATTEMPTS:
            locked_until = now + timedelta(minutes=POS_PIN_LOCKOUT_MINUTES)
            record.locked_until = locked_until
            record.failed_attempts = 0
            record.save(update_fields=['failed_attempts', 'locked_until', 'updated_at'])
            write_pos_pin_audit(
                action=StaffPosPinAuditLog.Action.LOCKOUT,
                staff_user=staff_user,
                branch=branch,
                actor=staff_user,
                ip_address=ip,
                metadata={'lockout_minutes': POS_PIN_LOCKOUT_MINUTES, 'for_logout': for_logout},
            )
            return PosPinVerifyResult(
                ok=False,
                message=f'Too many failed attempts. Try again in {POS_PIN_LOCKOUT_MINUTES} minutes.',
                remaining_attempts=0,
                locked_until=locked_until.isoformat(),
            )

        record.save(update_fields=['failed_attempts', 'updated_at'])
        remaining = max(0, POS_PIN_MAX_FAILED_ATTEMPTS - record.failed_attempts)
        write_pos_pin_audit(
            action=StaffPosPinAuditLog.Action.VERIFY_FAILED,
            staff_user=staff_user,
            branch=branch,
            actor=staff_user,
            ip_address=ip,
            metadata={'remaining_attempts': remaining, 'for_logout': for_logout},
        )
        return PosPinVerifyResult(
            ok=False,
            message='Incorrect PIN.',
            remaining_attempts=remaining,
        )

    record.failed_attempts = 0
    record.locked_until = None
    record.save(update_fields=['failed_attempts', 'locked_until', 'updated_at'])

    if for_logout:
        clear_pos_pin_unlock(session_id=session_id)
        write_pos_pin_audit(
            action=StaffPosPinAuditLog.Action.LOGOUT_CONFIRMED,
            staff_user=staff_user,
            branch=branch,
            actor=staff_user,
            ip_address=ip,
            metadata={},
        )
        return PosPinVerifyResult(ok=True, message='POS logout confirmed.', unlocked=False)

    grant_pos_pin_unlock(session_id=session_id, staff_user_id=staff_user.id, branch_id=branch.id)
    write_pos_pin_audit(
        action=StaffPosPinAuditLog.Action.VERIFY_SUCCESS,
        staff_user=staff_user,
        branch=branch,
        actor=staff_user,
        ip_address=ip,
        metadata={},
    )
    return PosPinVerifyResult(ok=True, message='POS unlocked.', unlocked=True)
