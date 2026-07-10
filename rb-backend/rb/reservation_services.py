"""Reservation business rules: validation, capacity, status transitions."""

import datetime
import re

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from rb.models import Branch, Reservation, TimeSlot
from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

CAPACITY_STATUSES = (
    Reservation.Status.PENDING,
    Reservation.Status.CONFIRMED,
    Reservation.Status.SEATED,
)

VIRTUAL_SLOT_MAX_CAPACITY = 50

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


def normalize_guest_phone(value: str) -> str:
    digits = re.sub(r'\D', '', value or '')
    if len(digits) != 10:
        raise serializers.ValidationError('Phone must be exactly 10 digits.')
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


def validate_reservation_booking_allowed(branch: Branch, reservation_date, reservation_time):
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

    reservation_dt = timezone.make_aware(datetime.datetime.combine(reservation_date, reservation_time))
    if reservation_dt <= timezone.now():
        raise serializers.ValidationError('Reservation must be in the future.')


def get_max_capacity_for_time(branch: Branch, reservation_date, reservation_time) -> int:
    weekday = reservation_date.weekday()
    configured = TimeSlot.objects.filter(branch=branch, day_of_week=weekday, is_active=True)
    if not configured.exists():
        return VIRTUAL_SLOT_MAX_CAPACITY

    for row in configured:
        start = _parse_time(row.start_time)
        end = _parse_time(row.end_time)
        if start and end and start <= reservation_time < end:
            return row.max_capacity
    return VIRTUAL_SLOT_MAX_CAPACITY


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


def assert_slot_has_capacity(branch: Branch, reservation_date, reservation_time, *, exclude_id=None):
    max_capacity = get_max_capacity_for_time(branch, reservation_date, reservation_time)
    booked = count_slot_bookings(branch.id, reservation_date, reservation_time, exclude_id=exclude_id)
    if booked >= max_capacity:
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
def create_reservation_atomically(**reservation_kwargs) -> Reservation:
    branch = reservation_kwargs['branch']
    reservation_date = reservation_kwargs['reservation_date']
    reservation_time = reservation_kwargs['reservation_time']

    Branch.objects.select_for_update().filter(pk=branch.pk).first()
    validate_reservation_booking_allowed(branch, reservation_date, reservation_time)
    assert_slot_has_capacity(branch, reservation_date, reservation_time)
    return Reservation.objects.create(**reservation_kwargs)
