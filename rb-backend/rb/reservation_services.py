"""Reservation business rules: validation, capacity, status transitions."""

import datetime
import re

from django.db import transaction
from rest_framework import serializers

from rb.business_timezone import (
    BUSINESS_TZ,
    business_local_now_for,
    business_tz_name,
    combine_business_datetime,
)
from rb.models import Branch, Reservation, TimeSlot
from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

CAPACITY_STATUSES = (
    Reservation.Status.PENDING,
    Reservation.Status.CONFIRMED,
    Reservation.Status.SEATED,
)

# Back-compat alias — prefer resolve_business_tz / BUSINESS_TZ from business_timezone.
# Availability windows use the branch record via business_timezone helpers, not a
# reservation-only hard-coded IST constant.
RESERVATION_TZ = BUSINESS_TZ
# Customer bookings must start at least this far in the future (prep / arrival buffer).
MIN_BOOKING_LEAD_MINUTES = 30

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    Reservation.Status.PENDING: {
        Reservation.Status.CONFIRMED,
        Reservation.Status.REJECTED,
    },
    Reservation.Status.CONFIRMED: {
        Reservation.Status.SEATED,
        Reservation.Status.CANCELLED,
    },
    Reservation.Status.SEATED: {
        Reservation.Status.COMPLETED,
        Reservation.Status.NO_SHOW,
    },
}


def reservation_local_now(*, branch=None, restaurant=None, now=None):
    """Restaurant-local 'now'. Timezone from branch/restaurant via business_timezone."""
    return business_local_now_for(branch=branch, restaurant=restaurant, now=now)


def reservation_datetime(reservation_date, reservation_time, *, branch=None, restaurant=None):
    """Interpret a calendar date + clock time in the branch business timezone (not UTC)."""
    return combine_business_datetime(
        reservation_date,
        reservation_time,
        branch=branch,
        restaurant=restaurant,
    )


def is_reservation_slot_bookable(
    reservation_date,
    reservation_time,
    *,
    now=None,
    min_lead_minutes=MIN_BOOKING_LEAD_MINUTES,
    branch=None,
    restaurant=None,
) -> bool:
    """True when the slot starts after now + lead buffer in restaurant-local time.

    Local clock / calendar day come from ``business_timezone.resolve_business_tz``
    (branch or restaurant field when set; otherwise Asia/Kolkata).
    """
    now = now or reservation_local_now(branch=branch, restaurant=restaurant)
    start = reservation_datetime(
        reservation_date,
        reservation_time,
        branch=branch,
        restaurant=restaurant,
    )
    return start > now + datetime.timedelta(minutes=min_lead_minutes)


def normalize_guest_phone(value: str) -> str:
    digits = re.sub(r'\D', '', value or '')
    if len(digits) != 10:
        raise serializers.ValidationError('Phone must be exactly 10 digits.')
    if not re.match(r'^[6-9]', digits):
        raise serializers.ValidationError(
            'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.'
        )
    return digits


def _parse_time(value):
    if not value:
        return None
    text = str(value).strip()
    if len(text) == 5:
        text = f'{text}:00'
    try:
        return datetime.time.fromisoformat(text)
    except ValueError:
        return None


def restaurant_accepts_dine_in(restaurant) -> bool:
    service_types = restaurant.service_types or []
    return 'dine_in' in service_types


def validate_reservation_booking_allowed(
    branch: Branch,
    reservation_date,
    reservation_time,
    *,
    min_lead_minutes=MIN_BOOKING_LEAD_MINUTES,
    enforce_advance_booking_limit=True,
):
    restaurant = branch.restaurant
    if not branch.is_active:
        raise serializers.ValidationError('Branch is not accepting reservations.')

    if not restaurant.is_active or restaurant.approval_status != restaurant.ApprovalStatus.APPROVED:
        raise serializers.ValidationError('Restaurant is not accepting reservations.')

    if is_restaurant_temporarily_closed(restaurant):
        raise serializers.ValidationError(
            'This restaurant is temporarily closed and not accepting new reservations.'
        )

    if not restaurant_accepts_dine_in(restaurant):
        raise serializers.ValidationError('Dine-in reservations are not enabled for this restaurant.')

    if not is_reservation_slot_bookable(
        reservation_date,
        reservation_time,
        min_lead_minutes=min_lead_minutes,
        branch=branch,
        restaurant=restaurant,
    ):
        if min_lead_minutes > 0:
            raise serializers.ValidationError(
                f'Reservation must be at least {min_lead_minutes} minutes in the future.'
            )
        raise serializers.ValidationError('Reservation must be in the future.')

    # Restaurant.advance_booking_days: max days ahead customers may book (inclusive of today+N).
    # 0 / unset → unlimited (owner may clear the window in settings). Staff/phone may bypass.
    if enforce_advance_booking_limit:
        days = int(getattr(restaurant, 'advance_booking_days', 0) or 0)
        if days > 0:
            today = reservation_local_now(branch=branch, restaurant=restaurant).date()
            max_date = today + datetime.timedelta(days=days)
            if reservation_date > max_date:
                raise serializers.ValidationError(
                    f'This restaurant only accepts bookings up to {days} days in advance.'
                )


def get_owner_capacity_ceiling(branch: Branch, reservation_date, reservation_time):
    """
    Optional owner TimeSlot.max_capacity for the given time, or None.

    Virtual/hours-generated paths (no matching TimeSlot) return None — never invent 50.
    """
    weekday = reservation_date.weekday()
    configured = TimeSlot.objects.filter(branch=branch, day_of_week=weekday, is_active=True)
    if not configured.exists():
        return None

    for row in configured:
        start = _parse_time(row.start_time)
        end = _parse_time(row.end_time)
        if not start or not end:
            continue
        if row.closes_next_day:
            # Overnight window covers [start, midnight) on this day.
            if reservation_time >= start:
                return row.max_capacity
            continue
        if start <= reservation_time < end:
            return row.max_capacity
    return None


def count_slot_bookings(branch_id: int, reservation_date, reservation_time, *, exclude_id=None) -> int:
    qs = Reservation.objects.filter(
        branch_id=branch_id,
        reservation_date=reservation_date,
        reservation_time=reservation_time,
        status__in=CAPACITY_STATUSES,
    )
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    return qs.count()


def assert_slot_has_capacity(
    branch: Branch,
    reservation_date,
    reservation_time,
    *,
    party_size=None,
    duration_minutes=60,
    exclude_id=None,
    table=None,
    allow_without_tables=False,
):
    """
    Enforce the same table-based remaining capacity as slot-list display.

    When a specific table is selected, skip this check — table conflict validation
    is the source of truth for that path.

    Branches with no active tables: online customers get a clear seating message;
    staff/phone (allow_without_tables=True) may still book.
    """
    if table is not None:
        return

    from rb.models import Table

    if not Table.objects.filter(branch=branch, is_active=True).exists():
        if allow_without_tables:
            return
        raise serializers.ValidationError(
            "This restaurant hasn't set up table seating yet — please call to reserve."
        )

    from rb.reservation_utils import compute_slot_capacity

    capacity = compute_slot_capacity(
        branch,
        reservation_date,
        reservation_time,
        party_size,
        owner_ceiling=get_owner_capacity_ceiling(branch, reservation_date, reservation_time),
        exclude_id=exclude_id,
        duration_minutes=duration_minutes or 60,
    )
    if capacity['remaining_capacity'] <= 0:
        raise serializers.ValidationError('This time slot is full.')


def assert_valid_status_transition(current_status: str, new_status: str):
    if current_status == new_status:
        return
    allowed = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
    if new_status not in allowed:
        raise serializers.ValidationError(
            f'Invalid status transition: {current_status} → {new_status}.'
        )


@transaction.atomic
def create_reservation_atomically(
    *,
    min_lead_minutes=MIN_BOOKING_LEAD_MINUTES,
    allow_without_tables=False,
    enforce_advance_booking_limit=True,
    **reservation_kwargs,
) -> Reservation:
    branch = reservation_kwargs['branch']
    reservation_date = reservation_kwargs['reservation_date']
    reservation_time = reservation_kwargs['reservation_time']

    Branch.objects.select_for_update().filter(pk=branch.pk).first()
    validate_reservation_booking_allowed(
        branch,
        reservation_date,
        reservation_time,
        min_lead_minutes=min_lead_minutes,
        enforce_advance_booking_limit=enforce_advance_booking_limit,
    )
    assert_slot_has_capacity(
        branch,
        reservation_date,
        reservation_time,
        party_size=reservation_kwargs.get('party_size'),
        duration_minutes=reservation_kwargs.get('duration_minutes', 60),
        table=reservation_kwargs.get('table'),
        allow_without_tables=allow_without_tables,
    )
    return Reservation.objects.create(**reservation_kwargs)


def reservation_timezone_name(*, branch=None, restaurant=None) -> str:
    """IANA timezone string for slot APIs (defaults to Asia/Kolkata)."""
    return business_tz_name(branch=branch, restaurant=restaurant)
