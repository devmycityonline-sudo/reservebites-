"""Staff Access Level presets — keep in sync with rb-frontend staffFormShared ROLE_PRESETS.

Access is fixed to exactly four roles. Module permission flags still exist on
RestaurantStaff for enforcement helpers, but are ALWAYS derived from the role
and must not be set independently via the staff API.
"""

from __future__ import annotations

from rb.models import RestaurantStaff

# UI / API Access Level ids (not identical to RestaurantStaff.StaffRole for waiter).
ACCESS_ROLE_WAITER = 'waiter'
ACCESS_ROLE_MANAGER = 'manager'
ACCESS_ROLE_KITCHEN = 'kitchen'
ACCESS_ROLE_POS_MANAGER = 'pos_manager'

ACCESS_ROLES = (
    ACCESS_ROLE_WAITER,
    ACCESS_ROLE_MANAGER,
    ACCESS_ROLE_KITCHEN,
    ACCESS_ROLE_POS_MANAGER,
)

# Module keys must match RestaurantStaff.DEFAULT_PERMISSIONS.
ROLE_PRESETS: dict[str, dict[str, bool]] = {
    ACCESS_ROLE_WAITER: {
        'orders': True,
        'menu': False,
        'tables': True,
        'reservations': False,
        'takeaway': False,
        'pos': False,
        'kds': False,
        'inventory': False,
    },
    ACCESS_ROLE_MANAGER: {
        'orders': True,
        'menu': True,
        'tables': True,
        'reservations': True,
        'takeaway': True,
        'pos': True,
        'kds': True,
        'inventory': True,
    },
    ACCESS_ROLE_KITCHEN: {
        'orders': False,
        'menu': True,
        'tables': False,
        'reservations': False,
        'takeaway': True,
        'pos': False,
        'kds': True,
        'inventory': True,
    },
    # POS operator: needs menu/tables/orders to load the POS UI (categories, floor plan, live orders).
    # Not a full manager — reservations / takeaway / KDS / inventory stay off.
    ACCESS_ROLE_POS_MANAGER: {
        'orders': True,
        'menu': True,
        'tables': True,
        'reservations': False,
        'takeaway': False,
        'pos': True,
        'kds': False,
        'inventory': False,
    },
}

ACCESS_ROLE_TO_DB_ROLE = {
    ACCESS_ROLE_WAITER: RestaurantStaff.StaffRole.STAFF,
    ACCESS_ROLE_MANAGER: RestaurantStaff.StaffRole.MANAGER,
    ACCESS_ROLE_KITCHEN: RestaurantStaff.StaffRole.KITCHEN,
    ACCESS_ROLE_POS_MANAGER: RestaurantStaff.StaffRole.POS_MANAGER,
}


def normalize_staff_permissions(value: dict | None) -> dict[str, bool]:
    if not value:
        return dict(RestaurantStaff.DEFAULT_PERMISSIONS)
    return {key: bool(value.get(key, False)) for key in RestaurantStaff.DEFAULT_PERMISSIONS}


def _matches_preset(perms: dict[str, bool], preset: dict[str, bool]) -> bool:
    return all(perms.get(key, False) is preset[key] for key in preset)


def permissions_for_access_role(access_role: str) -> dict[str, bool]:
    if access_role not in ROLE_PRESETS:
        from rest_framework.serializers import ValidationError

        raise ValidationError(
            {'role': f'Invalid access role. Choose one of: {", ".join(ACCESS_ROLES)}.'}
        )
    return dict(ROLE_PRESETS[access_role])


def db_role_for_access_role(access_role: str) -> str:
    return ACCESS_ROLE_TO_DB_ROLE[access_role]


def detect_access_role(permissions: dict | None) -> str | None:
    """Return Access Level id if permissions exactly match a fixed preset; else None."""
    perms = normalize_staff_permissions(permissions)
    # Manager before kitchen/waiter: manager is a superset of several flags.
    for access_role in (
        ACCESS_ROLE_MANAGER,
        ACCESS_ROLE_KITCHEN,
        ACCESS_ROLE_POS_MANAGER,
        ACCESS_ROLE_WAITER,
    ):
        if _matches_preset(perms, ROLE_PRESETS[access_role]):
            return access_role
    return None


def derive_staff_role(permissions: dict | None) -> str:
    """Map permission flags to RestaurantStaff.StaffRole (presets only; custom → staff)."""
    access = detect_access_role(permissions)
    if access is None:
        return RestaurantStaff.StaffRole.STAFF
    return db_role_for_access_role(access)


def require_at_least_one_permission(perms: dict[str, bool]) -> dict[str, bool]:
    """Legacy helper — fixed roles always include ≥1 module; kept for older imports/tests."""
    if not any(perms.values()):
        from rest_framework.serializers import ValidationError

        raise ValidationError('Enable at least one module permission.')
    return perms


def resolve_role_and_permissions(*, role: str | None, permissions: dict | None) -> tuple[str, dict[str, bool]]:
    """
    Resolve Access Level + derived permission flags for create/update.

    - Prefer explicit `role` (one of ACCESS_ROLES); permissions are derived server-side.
    - If only `permissions` is sent: accept only when they exactly match a fixed preset.
    - Custom / mismatched permission payloads are rejected.
    """
    from rest_framework.serializers import ValidationError

    if role is not None and role != '':
        access_role = str(role).strip()
        if access_role not in ACCESS_ROLES:
            raise ValidationError(
                {'role': f'Invalid access role. Choose one of: {", ".join(ACCESS_ROLES)}.'}
            )
        derived = permissions_for_access_role(access_role)
        if permissions is not None:
            incoming = normalize_staff_permissions(permissions)
            if not _matches_preset(incoming, derived):
                raise ValidationError(
                    {
                        'permissions': (
                            'Custom module permissions are not allowed. '
                            'Permissions are fixed by the selected Access Level role.'
                        )
                    }
                )
        return access_role, derived

    if permissions is not None:
        incoming = normalize_staff_permissions(permissions)
        access_role = detect_access_role(incoming)
        if access_role is None:
            raise ValidationError(
                {
                    'role': (
                        'Custom module permissions are not allowed. '
                        'Select one of the fixed Access Level roles: '
                        f'{", ".join(ACCESS_ROLES)}.'
                    )
                }
            )
        return access_role, permissions_for_access_role(access_role)

    raise ValidationError({'role': 'Access Level role is required.'})
