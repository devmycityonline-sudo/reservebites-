"""SaaS device entitlements — BranchAddonSubscription is the source of truth.

BranchDeviceAllocation is legacy (superadmin MRR display only); do not use it for billing
or runtime enforcement.
"""

from __future__ import annotations

import threading
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone as dt_timezone
from typing import TYPE_CHECKING, Any, Iterator

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

if TYPE_CHECKING:
    from rb.models import Branch, Restaurant

DEVICE_ADDON_CODES = frozenset({'kiosk', 'pos', 'kds'})
FEATURE_ADDON_CODES = frozenset({'kiosk', 'pos', 'kds', 'captain_app'})
ALWAYS_ON_FEATURE_CODES = frozenset({'delivery'})
ALL_FEATURE_CODES = FEATURE_ADDON_CODES | ALWAYS_ON_FEATURE_CODES
TRIAL_DEVICE_CAPACITY = 1

PLAN_INCLUDED_FIELD = {
    'kiosk': 'included_kiosk',
    'pos': 'included_pos',
    'kds': 'included_kds',
}

SESSION_TTL_SECONDS = 90 * 60
# Abandoned terminals (crash / hung spinner / closed tab) free the slot after this
# much inactivity, even if hard TTL has not elapsed yet.
SESSION_STALE_SECONDS = 45 * 60
# Kiosk devices heartbeat every ~60s. After this much without last_sync they are
# treated as abandoned and auto-deactivated so they stop consuming capacity.
# Devices that never heartbeated use created_at as the activity clock.
KIOSK_STALE_SECONDS = 15 * 60
# Mutex around cache get→check→set for POS/KDS slots.
DEVICE_SLOT_LOCK_WAIT_SECONDS = 5.0

DEVICE_LABELS = {
    'pos': 'POS',
    'kds': 'KDS',
    'kiosk': 'Kiosk',
}

# In-process locks (FileBasedCache is not safe for concurrent file IO / SETNX races).
_local_slot_locks: dict[str, threading.Lock] = {}
_local_slot_locks_guard = threading.Lock()


def _session_cache_key(branch_id: int, device_code: str) -> str:
    return f'saas_device_sessions:{branch_id}:{device_code}'


def _local_device_slot_lock(branch_id: int, device_code: str) -> threading.Lock:
    key = f'{branch_id}:{device_code}'
    with _local_slot_locks_guard:
        lock = _local_slot_locks.get(key)
        if lock is None:
            lock = threading.Lock()
            _local_slot_locks[key] = lock
        return lock


@contextmanager
def device_slot_lock(branch_id: int, device_code: str) -> Iterator[None]:
    """Exclusive lock for mutating concurrent device session maps.

    Combines an in-process threading.Lock (required for FileBasedCache / threaded
    workers) with select_for_update on Branch (cross-process / multi-worker).
    """
    local = _local_device_slot_lock(branch_id, device_code)
    if not local.acquire(timeout=DEVICE_SLOT_LOCK_WAIT_SECONDS):
        raise DeviceSlotLockTimeoutError(
            f'Could not lock {DEVICE_LABELS.get(device_code, device_code)} capacity for this branch. Try again.'
        )
    try:
        from rb.models import Branch

        with transaction.atomic():
            # Serialize across processes sharing the same DB (gunicorn workers, etc.).
            Branch.objects.select_for_update().filter(pk=branch_id).exists()
            yield
    finally:
        local.release()


class DeviceSlotLockTimeoutError(Exception):
    """Raised when a device session mutation cannot obtain the mutex in time."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


def is_device_addon_code(code: str) -> bool:
    return code in DEVICE_ADDON_CODES


def get_plan_included_units(plan, device_code: str) -> int:
    if plan is None or not is_device_addon_code(device_code):
        return 0
    field = PLAN_INCLUDED_FIELD[device_code]
    return max(0, int(getattr(plan, field, 0) or 0))


def get_restaurant_plan(branch: Branch):
    try:
        sub = branch.restaurant.saas_subscription
    except Exception:
        return None
    return sub.plan if sub else None


def _restaurant_subscription(branch: Branch):
    try:
        return branch.restaurant.saas_subscription
    except Exception:
        return None


def get_branch_addon_quantity(branch: Branch, addon_code: str) -> int:
    """Active BranchAddonSubscription quantity for any addon code (0 if none)."""
    from rb.saas_billing_models import AddonModule, BranchAddonSubscription

    addon = AddonModule.objects.filter(code=addon_code, is_active=True).first()
    if addon is None:
        return 0
    row = BranchAddonSubscription.objects.filter(
        branch=branch,
        addon=addon,
        is_active=True,
    ).first()
    return int(row.quantity) if row else 0


def get_branch_device_total(branch: Branch, device_code: str) -> int:
    """Total entitled devices from BranchAddonSubscription (trial default if never configured)."""
    if not is_device_addon_code(device_code):
        return 0
    from rb.saas_billing_models import AddonModule, BranchAddonSubscription, RestaurantSubscription

    addon = AddonModule.objects.filter(code=device_code, is_active=True).first()
    if addon is None:
        return 0
    row = BranchAddonSubscription.objects.filter(branch=branch, addon=addon).first()
    if row is not None:
        return int(row.quantity) if row.is_active else 0

    sub = _restaurant_subscription(branch)
    if sub is None or sub.status == RestaurantSubscription.Status.TRIAL:
        return TRIAL_DEVICE_CAPACITY
    return 0


def branch_feature_enabled(branch: Branch, feature_code: str) -> bool:
    """Feature entitlement for a branch.

    Delivery is always on. Device modules (pos/kds/kiosk) and Captain App:
    before purchase all open; after purchase the plan include or add-on qty must be > 0.
    """
    if feature_code in ALWAYS_ON_FEATURE_CODES:
        return True
    if feature_code not in FEATURE_ADDON_CODES:
        return True
    sub = _restaurant_subscription(branch)
    if sub is None:
        return True
    from rb.saas_billing_models import AddonModule, BranchAddonSubscription, RestaurantSubscription

    if sub.status == RestaurantSubscription.Status.CANCELLED:
        return False

    # Pre-purchase: show every module regardless of draft add-on quantities.
    if sub.status in (
        RestaurantSubscription.Status.TRIAL,
        RestaurantSubscription.Status.PENDING_ACTIVATION,
    ):
        return True

    if (
        feature_code == 'captain_app'
        and sub.plan_id
        and int(getattr(sub.plan, 'included_captain_app', 0) or 0) > 0
    ):
        return True

    addon = AddonModule.objects.filter(code=feature_code, is_active=True).first()
    if addon is None:
        return False
    row = BranchAddonSubscription.objects.filter(branch=branch, addon=addon).first()
    if row is not None:
        return bool(row.is_active and int(row.quantity) > 0)

    # Purchased plan/addons but this module was never enabled → locked.
    return False


def get_branch_features(branch: Branch) -> dict[str, bool]:
    return {code: branch_feature_enabled(branch, code) for code in sorted(ALL_FEATURE_CODES)}


def restaurant_has_any_addon_entitlement(restaurant: Restaurant) -> bool:
    from rb.saas_billing_models import BranchAddonSubscription

    return BranchAddonSubscription.objects.filter(
        branch__restaurant=restaurant,
        is_active=True,
        quantity__gt=0,
    ).exists()


def ensure_plan_included_device_floors(restaurant: Restaurant) -> None:
    """No-op: plan includes are billing discounts only — owners may set device qty to 0."""
    return


def get_billable_device_units(total: int, included: int) -> int:
    return max(0, int(total) - int(included))


def billable_units_for_branch_addon(branch: Branch, device_code: str, total_qty: int, plan=None) -> int:
    plan = plan if plan is not None else get_restaurant_plan(branch)
    included = get_plan_included_units(plan, device_code)
    return get_billable_device_units(total_qty, included)


def get_minimum_device_quantity(branch: Branch, device_code: str) -> int:
    """
    Lowest allowed BranchAddonSubscription.quantity for this device type.

    Prunes stale sessions/devices first so abandoned slots do not block a
    legitimate downgrade. Kiosk = active DB rows; POS/KDS = live cache sessions.
    """
    if not is_device_addon_code(device_code):
        return 0
    if device_code == 'kiosk':
        return count_active_kiosks(branch, prune=True)
    # POS / KDS: _load_sessions already drops expired + stale entries.
    return active_device_session_count(branch.id, device_code)


def device_quantity_floor_error(device_code: str, minimum: int, requested: int) -> str:
    """Clear reject message when an owner tries to set quantity below in-use."""
    label = DEVICE_LABELS.get(device_code, device_code.upper())
    if device_code == 'kiosk':
        return (
            f'Cannot reduce {label} seats to {requested} — {minimum} are currently active. '
            f'Deactivate unused kiosks under Billing → Active devices, then try again.'
        )
    return (
        f'Cannot reduce {label} seats to {requested} — {minimum} are currently in active use. '
        f'Ask staff to log out, or free sessions under Billing → Active devices '
        f'(inactive sessions clear automatically), then try again.'
    )


class DeviceQuantityTooLowError(Exception):
    """Raised when syncing addon quantities below currently in-use devices."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


def prune_stale_active_kiosks(branch: Branch | None = None) -> int:
    """
    Deactivate abandoned kiosk devices that still hold status=active.

    Mirrors POS/KDS stale-session prune, but for DB-backed kiosk rows: without
    this, forgotten test devices keep counting against entitled capacity forever.
    Returns number of kiosks deactivated.
    """
    from datetime import timedelta

    from rb.models import Kiosk

    cutoff = timezone.now() - timedelta(seconds=KIOSK_STALE_SECONDS)
    qs = Kiosk.objects.filter(status=Kiosk.Status.ACTIVE)
    if branch is not None:
        qs = qs.filter(branch=branch)

    # Never synced: abandon if registration itself is older than the stale window.
    never_synced = qs.filter(last_sync__isnull=True, created_at__lt=cutoff)
    # Synced once but heartbeat stopped.
    heartbeat_stale = qs.filter(last_sync__isnull=False, last_sync__lt=cutoff)

    stale_ids = list(never_synced.values_list('id', flat=True)) + list(
        heartbeat_stale.values_list('id', flat=True)
    )
    if not stale_ids:
        return 0
    return Kiosk.objects.filter(id__in=stale_ids).update(status=Kiosk.Status.INACTIVE)


def deactivate_kiosk_device(branch: Branch, kiosk_id: str) -> tuple[bool, str]:
    """Owner-driven free of a kiosk capacity slot (sets status=inactive)."""
    from rb.models import Kiosk

    kiosk = Kiosk.objects.filter(branch=branch, pk=kiosk_id).first()
    if kiosk is None:
        return False, 'Kiosk not found for this branch.'
    if kiosk.status != Kiosk.Status.ACTIVE:
        return True, ''
    kiosk.status = Kiosk.Status.INACTIVE
    kiosk.save(update_fields=['status'])
    return True, ''


def count_active_kiosks(branch: Branch, *, prune: bool = True) -> int:
    from rb.models import Kiosk

    if prune:
        prune_stale_active_kiosks(branch)
    return Kiosk.objects.filter(branch=branch, status=Kiosk.Status.ACTIVE).count()


def provision_branch_device_addons(
    branch: Branch,
    *,
    kiosk_qty: int = 0,
    pos_qty: int = 0,
    kds_qty: int = 0,
) -> None:
    """Ensure BranchAddonSubscription rows exist for kiosk/pos/kds (0 = not purchased)."""
    from rb.saas_billing_models import AddonModule, BranchAddonSubscription

    quantities = {
        'kiosk': max(0, int(kiosk_qty)),
        'pos': max(0, int(pos_qty)),
        'kds': max(0, int(kds_qty)),
    }
    addons = {
        a.code: a
        for a in AddonModule.objects.filter(code__in=DEVICE_ADDON_CODES, is_active=True)
    }
    for code, qty in quantities.items():
        addon = addons.get(code)
        if addon is None:
            continue
        row, created = BranchAddonSubscription.objects.get_or_create(
            branch=branch,
            addon=addon,
            defaults={'quantity': qty, 'is_active': qty > 0},
        )
        if created:
            continue
        # Never reduce an existing entitlement on provision; only raise or activate.
        if qty > 0 and (not row.is_active or row.quantity < qty):
            row.quantity = max(int(row.quantity or 0), qty)
            row.is_active = True
            row.deactivated_at = None
            row.save(update_fields=['quantity', 'is_active', 'deactivated_at', 'updated_at'])


def sync_branch_device_addon_quantities(
    branch: Branch,
    *,
    kiosk_qty: int | None = None,
    pos_qty: int | None = None,
    kds_qty: int | None = None,
) -> dict[str, int]:
    """Upsert SaaS device addon totals (used when owner branch form sets device counts)."""
    from rb.saas_billing_models import AddonModule, BranchAddonSubscription

    incoming = {}
    if kiosk_qty is not None:
        incoming['kiosk'] = max(0, int(kiosk_qty))
    if pos_qty is not None:
        incoming['pos'] = max(0, int(pos_qty))
    if kds_qty is not None:
        incoming['kds'] = max(0, int(kds_qty))

    addons = {
        a.code: a
        for a in AddonModule.objects.filter(code__in=DEVICE_ADDON_CODES, is_active=True)
    }
    for code, qty in incoming.items():
        addon = addons.get(code)
        if addon is None:
            continue
        minimum = get_minimum_device_quantity(branch, code)
        if qty < minimum:
            raise DeviceQuantityTooLowError(device_quantity_floor_error(code, minimum, qty))
        row, _ = BranchAddonSubscription.objects.get_or_create(
            branch=branch,
            addon=addon,
            defaults={'quantity': qty, 'is_active': qty > 0},
        )
        row.quantity = qty
        row.is_active = qty > 0
        row.deactivated_at = None if qty > 0 else timezone.now()
        row.save(update_fields=['quantity', 'is_active', 'deactivated_at', 'updated_at'])

    return {code: get_branch_device_total(branch, code) for code in DEVICE_ADDON_CODES}


def _normalize_session_entry(raw: Any) -> dict[str, Any] | None:
    now = time.time()
    if isinstance(raw, (int, float)):
        expires_at = float(raw)
        if expires_at <= now:
            return None
        login_at_iso = datetime.fromtimestamp(
            expires_at - SESSION_TTL_SECONDS, tz=dt_timezone.utc
        ).isoformat()
        last_seen = expires_at - SESSION_TTL_SECONDS
        if now - last_seen > SESSION_STALE_SECONDS:
            return None
        return {
            'expires_at': expires_at,
            'last_seen': last_seen,
            'user_id': None,
            'display_name': 'Unknown user',
            'role': 'unknown',
            'login_at': login_at_iso,
        }
    if not isinstance(raw, dict):
        return None
    expires_at = float(raw.get('expires_at') or 0)
    if expires_at <= now:
        return None

    last_seen = raw.get('last_seen')
    if last_seen is None:
        # Legacy rows: infer activity from login_at, else treat as acquired at expires-TTL.
        login_at = raw.get('login_at')
        inferred = None
        if login_at:
            try:
                from django.utils.dateparse import parse_datetime

                parsed = parse_datetime(str(login_at))
                if parsed is not None:
                    if timezone.is_naive(parsed):
                        parsed = timezone.make_aware(parsed, dt_timezone.utc)
                    inferred = parsed.timestamp()
            except Exception:
                inferred = None
        last_seen = inferred if inferred is not None else (expires_at - SESSION_TTL_SECONDS)
    else:
        last_seen = float(last_seen)

    if now - float(last_seen) > SESSION_STALE_SECONDS:
        return None

    return {
        'expires_at': expires_at,
        'last_seen': float(last_seen),
        'user_id': raw.get('user_id'),
        'display_name': raw.get('display_name') or 'Unknown user',
        'role': raw.get('role') or 'unknown',
        'login_at': raw.get('login_at')
        or datetime.fromtimestamp(expires_at - SESSION_TTL_SECONDS, tz=dt_timezone.utc).isoformat(),
    }


def _load_sessions(branch_id: int, device_code: str) -> dict[str, dict[str, Any]]:
    key = _session_cache_key(branch_id, device_code)
    raw = cache.get(key) or {}
    sessions: dict[str, dict[str, Any]] = {}
    for session_id, entry in raw.items():
        normalized = _normalize_session_entry(entry)
        if normalized is not None:
            sessions[str(session_id)] = normalized
    # Persist pruned map so expired/stale orphans do not linger in file cache.
    if isinstance(raw, dict) and len(sessions) != len(raw):
        _save_sessions(branch_id, device_code, sessions)
    return sessions


def _save_sessions(branch_id: int, device_code: str, sessions: dict[str, dict[str, Any]]) -> None:
    key = _session_cache_key(branch_id, device_code)
    if sessions:
        cache.set(key, sessions, SESSION_TTL_SECONDS)
    else:
        cache.delete(key)


def device_capacity_error_message(
    device_code: str,
    *,
    in_use: int,
    capacity: int,
) -> str:
    label = DEVICE_LABELS.get(device_code, device_code.upper())
    if device_code == 'pos':
        return (
            f'{label} is at capacity for this branch ({in_use}/{capacity} in use). '
            'Ask a colleague to log out, or open Billing → Active devices to release a stuck session '
            '(or add more POS capacity).'
        )
    if device_code == 'kds':
        return (
            f'{label} is at capacity for this branch ({in_use}/{capacity} in use). '
            'Ask a colleague to disconnect, or add more KDS capacity in Billing.'
        )
    return f'{label} is at capacity for this branch ({in_use}/{capacity} in use).'


def try_acquire_device_session(
    branch_id: int,
    device_code: str,
    session_id: str,
    allowed: int,
    *,
    metadata: dict[str, Any] | None = None,
) -> tuple[bool, str | None]:
    """Reserve a concurrent device slot (POS login / KDS websocket).

    Returns (True, None) on success, (False, error_message) when at capacity.
    Re-acquiring an existing session_id only refreshes TTL — existing sessions are untouched.
    Serialized via device_slot_lock so concurrent last-slot races cannot both succeed.
    """
    if allowed <= 0:
        in_use = active_device_session_count(branch_id, device_code)
        return False, device_capacity_error_message(device_code, in_use=in_use, capacity=allowed)

    session_id = str(session_id)
    try:
        with device_slot_lock(branch_id, device_code):
            sessions = _load_sessions(branch_id, device_code)
            in_use = len(sessions)

            if session_id not in sessions and in_use >= allowed:
                return False, device_capacity_error_message(device_code, in_use=in_use, capacity=allowed)

            now = time.time()
            entry = dict(metadata or {})
            if session_id in sessions:
                entry = {**sessions[session_id], **entry}
            entry.setdefault('user_id', None)
            entry.setdefault('display_name', 'Unknown user')
            entry.setdefault('role', 'unknown')
            entry.setdefault('login_at', timezone.now().isoformat())
            entry['last_seen'] = now
            entry['expires_at'] = now + SESSION_TTL_SECONDS
            sessions[session_id] = entry
            _save_sessions(branch_id, device_code, sessions)
            return True, None
    except DeviceSlotLockTimeoutError as exc:
        return False, exc.message


def touch_device_session(branch_id: int, device_code: str, session_id: str) -> bool:
    """Refresh last_seen / TTL for an existing session. Returns False if missing/stale."""
    session_id = str(session_id)
    try:
        with device_slot_lock(branch_id, device_code):
            sessions = _load_sessions(branch_id, device_code)
            entry = sessions.get(session_id)
            if entry is None:
                return False
            now = time.time()
            entry = dict(entry)
            entry['last_seen'] = now
            entry['expires_at'] = now + SESSION_TTL_SECONDS
            sessions[session_id] = entry
            _save_sessions(branch_id, device_code, sessions)
            return True
    except DeviceSlotLockTimeoutError:
        return False


def release_device_session(branch_id: int, device_code: str, session_id: str) -> None:
    try:
        with device_slot_lock(branch_id, device_code):
            sessions = _load_sessions(branch_id, device_code)
            sessions.pop(str(session_id), None)
            _save_sessions(branch_id, device_code, sessions)
    except DeviceSlotLockTimeoutError:
        # Best-effort: still attempt an unlocked release so logout is not stuck forever.
        sessions = _load_sessions(branch_id, device_code)
        sessions.pop(str(session_id), None)
        _save_sessions(branch_id, device_code, sessions)


def active_device_session_count(branch_id: int, device_code: str) -> int:
    return len(_load_sessions(branch_id, device_code))


def list_device_sessions(branch_id: int, device_code: str) -> list[dict[str, Any]]:
    sessions = _load_sessions(branch_id, device_code)
    rows = []
    for session_id, entry in sorted(sessions.items(), key=lambda item: item[1].get('login_at') or ''):
        rows.append(
            {
                'session_id': session_id,
                'user_id': entry.get('user_id'),
                'display_name': entry.get('display_name') or 'Unknown user',
                'role': entry.get('role') or 'unknown',
                'login_at': entry.get('login_at'),
                'last_seen': datetime.fromtimestamp(
                    float(entry.get('last_seen') or entry['expires_at'] - SESSION_TTL_SECONDS),
                    tz=dt_timezone.utc,
                ).isoformat(),
                'expires_at': datetime.fromtimestamp(entry['expires_at'], tz=dt_timezone.utc).isoformat(),
            }
        )
    for index, row in enumerate(rows, start=1):
        row['slot_number'] = index
    return rows


def build_branch_device_usage(branch: Branch) -> dict[str, Any]:
    from rb.models import Kiosk

    prune_stale_active_kiosks(branch)

    pos_capacity = get_branch_device_total(branch, 'pos')
    kds_capacity = get_branch_device_total(branch, 'kds')
    kiosk_capacity = get_branch_device_total(branch, 'kiosk')
    pos_sessions = list_device_sessions(branch.id, 'pos')
    kds_sessions = list_device_sessions(branch.id, 'kds')
    kiosks = list(
        Kiosk.objects.filter(branch=branch)
        .order_by('name')
        .values('id', 'name', 'status', 'last_sync', 'created_at')
    )
    active_count = sum(1 for k in kiosks if k['status'] == 'active')
    for kiosk in kiosks:
        kiosk['id'] = str(kiosk['id'])
        if kiosk.get('last_sync'):
            kiosk['last_sync'] = kiosk['last_sync'].isoformat()
        if kiosk.get('created_at'):
            kiosk['created_at'] = kiosk['created_at'].isoformat()

    return {
        'branch_id': branch.id,
        'branch_name': branch.name,
        'branch_code': branch.branch_code,
        'pos': {
            'capacity': pos_capacity,
            'in_use': len(pos_sessions),
            'sessions': pos_sessions,
            'over_capacity': len(pos_sessions) > pos_capacity,
        },
        'kds': {
            'capacity': kds_capacity,
            'in_use': len(kds_sessions),
            'sessions': kds_sessions,
            'over_capacity': len(kds_sessions) > kds_capacity,
        },
        'kiosk': {
            'capacity': kiosk_capacity,
            'in_use': active_count,
            'devices': kiosks,
            'over_capacity': active_count > kiosk_capacity,
        },
    }


def build_restaurant_device_usage(restaurant: Restaurant) -> list[dict[str, Any]]:
    branches = restaurant.branches.filter(is_active=True).order_by('name')
    return [build_branch_device_usage(branch) for branch in branches]


def session_metadata_for_user(user, *, role: str | None = None) -> dict[str, Any]:
    resolved_role = role
    if resolved_role is None:
        from rb.models import User

        if user.role == User.Role.RESTAURANT_OWNER:
            resolved_role = 'owner'
        elif user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            resolved_role = 'staff'
        else:
            resolved_role = 'user'
    return {
        'user_id': user.id,
        'display_name': user.full_name or user.username or f'User {user.id}',
        'role': resolved_role,
        'login_at': timezone.now().isoformat(),
    }


def check_can_add_active_kiosk(branch: Branch) -> tuple[bool, str]:
    allowed = get_branch_device_total(branch, 'kiosk')
    active = count_active_kiosks(branch, prune=True)
    if active >= allowed:
        return (
            False,
            f'Kiosk limit reached ({active}/{allowed} active). '
            f'Deactivate an unused kiosk under Billing → Active devices, '
            f'or increase kiosks in Billing → Branch extras.',
        )
    return True, ''


def new_device_session_id() -> str:
    return uuid.uuid4().hex
