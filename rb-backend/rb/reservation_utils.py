import datetime

from django.db.models import Q, Sum
from django.utils import timezone

from rb.models import Floor, Reservation, Table

WEEKDAY_KEYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
]
WEEKDAY_LABELS = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
]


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


def generate_virtual_time_slots(branch, reservation_date, interval_minutes=30):
    """Build bookable slots from branch/restaurant operating_hours when no TimeSlot rows exist."""
    weekday = reservation_date.weekday()
    day_key = WEEKDAY_KEYS[weekday]

    hours_map = branch.operating_hours or {}
    if not hours_map and getattr(branch, 'restaurant', None):
        hours_map = branch.restaurant.operating_hours or {}

    day_hours = hours_map.get(day_key) or {}
    if day_hours and not day_hours.get('is_open', True):
        return []

    open_t = _parse_time(day_hours.get('open')) or datetime.time(11, 0)
    close_t = _parse_time(day_hours.get('close')) or datetime.time(22, 0)

    slots = []
    cursor = datetime.datetime.combine(reservation_date, open_t)
    end = datetime.datetime.combine(reservation_date, close_t)
    virtual_id = -1

    while cursor + datetime.timedelta(minutes=interval_minutes) <= end:
        slot_end = cursor + datetime.timedelta(minutes=interval_minutes)
        slots.append(
            {
                'id': virtual_id,
                'day_of_week': weekday,
                'day_name': WEEKDAY_LABELS[weekday],
                'start_time': cursor.time().strftime('%H:%M:%S'),
                'end_time': slot_end.time().strftime('%H:%M:%S'),
                'slot_duration_minutes': interval_minutes,
                'max_capacity': 50,
                'is_active': True,
            }
        )
        virtual_id -= 1
        cursor = slot_end

    now = timezone.localtime()
    if reservation_date == now.date():
        slots = [
            slot
            for slot in slots
            if datetime.time.fromisoformat(slot['start_time']) > now.time()
        ]

    return slots


def _matching_merge_group_ids(branch, party_size):
    """Merge groups whose combined capacity fits the party (ignores live floor status)."""
    return (
        Table.objects.filter(
            branch=branch,
            is_active=True,
            merge_group_id__isnull=False,
        )
        .values('merge_group_id')
        .annotate(
            total_capacity=Sum('capacity'),
            total_min=Sum('min_capacity'),
        )
        .filter(
            total_capacity__gte=party_size,
            total_min__lte=party_size,
        )
        .values_list('merge_group_id', flat=True)
    )


def _matching_merge_group_ids_relaxed(branch, party_size):
    """Merge groups with enough total capacity (ignore minimum)."""
    return (
        Table.objects.filter(
            branch=branch,
            is_active=True,
            merge_group_id__isnull=False,
        )
        .values('merge_group_id')
        .annotate(total_capacity=Sum('capacity'))
        .filter(total_capacity__gte=party_size)
        .values_list('merge_group_id', flat=True)
    )


def _tables_for_party_size(branch, party_size, *, relaxed=False):
    if relaxed:
        merged_group_ids = list(_matching_merge_group_ids_relaxed(branch, party_size))
        individual_match = Q(merge_group_id__isnull=True, capacity__gte=party_size)
    else:
        merged_group_ids = list(_matching_merge_group_ids(branch, party_size))
        individual_match = Q(
            merge_group_id__isnull=True,
            capacity__gte=party_size,
            min_capacity__lte=party_size,
        )

    merged_match = Q(merge_group_id__in=merged_group_ids) if merged_group_ids else Q(pk__in=[])
    return Table.objects.filter(branch=branch, is_active=True).filter(individual_match | merged_match)


def _expand_table_ids_with_merge_peers(table_ids, branch):
    if not table_ids:
        return set()
    expanded = set(table_ids)
    group_ids = (
        Table.objects.filter(id__in=table_ids, branch=branch, merge_group_id__isnull=False)
        .values_list('merge_group_id', flat=True)
        .distinct()
    )
    if group_ids:
        peer_ids = Table.objects.filter(
            branch=branch,
            merge_group_id__in=group_ids,
        ).values_list('id', flat=True)
        expanded.update(peer_ids)
    return expanded


def _dedupe_merge_group_tables(tables):
    standalone = []
    by_group = {}
    for table in tables:
        if not table.merge_group_id:
            standalone.append(table)
            continue
        group_id = table.merge_group_id
        current = by_group.get(group_id)
        if current is None:
            by_group[group_id] = table
        elif table.is_merge_primary and not current.is_merge_primary:
            by_group[group_id] = table
        elif not table.is_merge_primary and current.is_merge_primary:
            continue
        elif table.id < current.id:
            by_group[group_id] = table
    return standalone + list(by_group.values())


def _apply_reservation_conflicts(branch, deduped, reservation_date, reservation_time, duration_minutes):
    try:
        from rb.reservation_serializers import _reservation_overlaps

        active_statuses = (
            Reservation.Status.PENDING,
            Reservation.Status.CONFIRMED,
            Reservation.Status.SEATED,
        )
        reservations = Reservation.objects.filter(
            branch=branch,
            reservation_date=reservation_date,
            status__in=active_statuses,
            table__isnull=False,
        ).select_related('table')

        conflicting_ids = []
        for reservation in reservations:
            if _reservation_overlaps(
                reservation, reservation_date, reservation_time, duration_minutes
            ):
                if reservation.table_id:
                    conflicting_ids.append(reservation.table_id)

        blocked = _expand_table_ids_with_merge_peers(conflicting_ids, branch)
        return [table for table in deduped if table.id not in blocked]
    except Exception:
        return deduped


def get_reservation_available_tables(
    branch,
    reservation_date,
    party_size,
    reservation_time=None,
    duration_minutes=60,
):
    """
    Tables bookable for a future reservation.
    Uses merge-group combined capacity (same rules as owner table search).
    Does not use live floor status — only reservation time conflicts.
    """
    tables_qs = _tables_for_party_size(branch, party_size, relaxed=False).select_related('floor')
    deduped = _dedupe_merge_group_tables(
        list(tables_qs.order_by('floor__display_order', 'table_number'))
    )

    if not deduped:
        relaxed_qs = _tables_for_party_size(branch, party_size, relaxed=True).select_related('floor')
        deduped = _dedupe_merge_group_tables(
            list(relaxed_qs.order_by('floor__display_order', 'table_number'))
        )

    if reservation_time is not None:
        deduped = _apply_reservation_conflicts(
            branch, deduped, reservation_date, reservation_time, duration_minutes
        )

    return deduped


def get_branch_floors_for_booking(branch, tables):
    """Floors that have at least one bookable table."""
    floor_ids = {table.floor_id for table in tables if table.floor_id}
    if not floor_ids:
        has_unassigned = any(table.floor_id is None for table in tables)
        if has_unassigned:
            return [{'id': None, 'name': 'General'}]
        return []

    floors = list(
        Floor.objects.filter(branch=branch, is_active=True, id__in=floor_ids)
        .order_by('display_order', 'name')
        .values('id', 'name')
    )
    if any(table.floor_id is None for table in tables):
        floors.append({'id': None, 'name': 'General'})
    return floors
