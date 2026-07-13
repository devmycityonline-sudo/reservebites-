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
    from rb.operating_hours_utils import iter_day_intervals

    weekday = reservation_date.weekday()
    day_key = WEEKDAY_KEYS[weekday]

    hours_map = branch.operating_hours or {}
    if not hours_map and getattr(branch, 'restaurant', None):
        hours_map = branch.restaurant.operating_hours or {}

    day_hours = hours_map.get(day_key) or {}
    intervals = iter_day_intervals(day_hours, reservation_date, interval_minutes)

    slots = []
    for virtual_id, start_t, end_t in intervals:
        slots.append(
            {
                'id': virtual_id,
                'day_of_week': weekday,
                'day_name': WEEKDAY_LABELS[weekday],
                'start_time': start_t.strftime('%H:%M:%S'),
                'end_time': end_t.strftime('%H:%M:%S'),
                'slot_duration_minutes': interval_minutes,
                'max_capacity': 50,
                'is_active': True,
            }
        )

    now = timezone.localtime()
    if reservation_date == now.date():
        slots = [
            slot
            for slot in slots
            if datetime.time.fromisoformat(slot['start_time']) > now.time()
        ]

    return slots


def expand_configured_time_slots(slot_rows, reservation_date):
    """Expand owner-configured TimeSlot windows into bookable intervals."""
    slots = []
    virtual_id = -1
    for row in slot_rows:
        start = _parse_time(row.start_time)
        end = _parse_time(row.end_time)
        if not start or not end or start >= end:
            continue
        interval = row.slot_duration_minutes or 30
        cursor = datetime.datetime.combine(reservation_date, start)
        end_dt = datetime.datetime.combine(reservation_date, end)
        while cursor + datetime.timedelta(minutes=interval) <= end_dt:
            slot_end = cursor + datetime.timedelta(minutes=interval)
            slots.append(
                {
                    'id': virtual_id,
                    'day_of_week': row.day_of_week,
                    'day_name': WEEKDAY_LABELS[row.day_of_week],
                    'start_time': cursor.time().strftime('%H:%M:%S'),
                    'end_time': slot_end.time().strftime('%H:%M:%S'),
                    'slot_duration_minutes': interval,
                    'max_capacity': row.max_capacity,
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


def annotate_slots_with_capacity(branch, reservation_date, slots, party_size=None):
    from rb.reservation_services import CAPACITY_STATUSES, count_slot_bookings
    from rb.models import Reservation

    parsed_party_size = None
    max_tables_for_party = None
    if party_size is not None:
        try:
            parsed_party_size = int(party_size)
            if parsed_party_size > 0:
                max_tables_for_party = len(
                    _dedupe_merge_group_tables(
                        list(
                            _tables_for_party_size(branch, parsed_party_size).select_related('floor')
                        )
                    )
                )
        except (TypeError, ValueError):
            parsed_party_size = None

    annotated = []
    for slot in slots:
        start_time = datetime.time.fromisoformat(slot['start_time'])
        booked = count_slot_bookings(branch.id, reservation_date, start_time)
        config_max = int(slot.get('max_capacity') or 50)
        reservation_remaining = max(0, config_max - booked)

        if parsed_party_size and max_tables_for_party:
            available_tables = get_reservation_available_tables(
                branch,
                reservation_date,
                parsed_party_size,
                start_time,
            )
            table_remaining = len(available_tables)
            unassigned = Reservation.objects.filter(
                branch_id=branch.id,
                reservation_date=reservation_date,
                reservation_time=start_time,
                status__in=CAPACITY_STATUSES,
                table__isnull=True,
            ).count()
            table_remaining = max(0, table_remaining - unassigned)
            max_capacity = min(max_tables_for_party, config_max)
            remaining = min(table_remaining, reservation_remaining)
            booked_count = max(0, max_capacity - remaining)
        else:
            max_capacity = config_max
            remaining = reservation_remaining
            booked_count = booked

        annotated.append(
            {
                **slot,
                'booked_count': booked_count,
                'remaining_capacity': remaining,
                'is_full': remaining <= 0,
                'max_capacity': max_capacity,
            }
        )
    return annotated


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
