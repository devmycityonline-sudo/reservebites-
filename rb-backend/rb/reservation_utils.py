import datetime

from django.db.models import Q, Sum

from rb.models import Floor, Reservation, Table, TimeSlot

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

DEFAULT_SEED_SLOT_DURATION_MINUTES = 60
DEFAULT_SEED_MAX_CAPACITY = 20


def branch_has_online_reservation_slots(branch) -> bool:
    """True when the branch has at least one active owner-configured TimeSlot row."""
    return TimeSlot.objects.filter(branch=branch, is_active=True).exists()


def branch_accepts_online_reservations(branch) -> bool:
    """True when customers can book: custom TimeSlot rows or open operating hours."""
    if branch_has_online_reservation_slots(branch):
        return True
    return operating_hours_have_seedable_windows(resolve_branch_operating_hours(branch))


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


def generate_virtual_time_slots(
    branch,
    reservation_date,
    interval_minutes=30,
    *,
    apply_lead_filter=True,
    min_lead_minutes=None,
):
    """Build bookable slots from branch/restaurant operating_hours when no TimeSlot rows exist."""
    from rb.operating_hours_utils import iter_day_intervals, resolve_day_hours

    weekday = reservation_date.weekday()
    hours_map = resolve_branch_operating_hours(branch)
    restaurant_hours = getattr(getattr(branch, 'restaurant', None), 'operating_hours', None) or {}

    day_hours = resolve_day_hours(hours_map, weekday)
    if not day_hours:
        day_hours = resolve_day_hours(restaurant_hours, weekday)
    day_hours = day_hours or {}

    previous_day_hours = resolve_day_hours(hours_map, (weekday - 1) % 7)
    if not previous_day_hours:
        previous_day_hours = resolve_day_hours(restaurant_hours, (weekday - 1) % 7)
    previous_day_hours = previous_day_hours or {}

    intervals = iter_day_intervals(
        day_hours,
        reservation_date,
        interval_minutes,
        previous_day_hours=previous_day_hours,
    )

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
                # No owner ceiling on virtual slots — capacity comes from tables only.
                'max_capacity': None,
                'is_active': True,
            }
        )

    if apply_lead_filter:
        from rb.reservation_services import MIN_BOOKING_LEAD_MINUTES, is_reservation_slot_bookable

        lead = MIN_BOOKING_LEAD_MINUTES if min_lead_minutes is None else int(min_lead_minutes)
        slots = [
            slot
            for slot in slots
            if is_reservation_slot_bookable(
                reservation_date,
                datetime.time.fromisoformat(slot['start_time']),
                min_lead_minutes=lead,
                branch=branch,
            )
        ]

    return slots


def _start_covered_by_time_slot_rows(start, slot_rows) -> bool:
    """True when a clock time falls inside an owner-configured TimeSlot window."""
    for row in slot_rows:
        window_start = _parse_time(row.start_time)
        window_end = _parse_time(row.end_time)
        if not window_start or not window_end:
            continue
        if getattr(row, 'closes_next_day', False):
            if start >= window_start:
                return True
            continue
        if window_start <= start < window_end:
            return True
    return False


def expand_or_generate_slots(
    branch,
    reservation_date,
    *,
    apply_lead_filter=True,
    min_lead_minutes=None,
    interval_minutes=30,
):
    """Opening-hours intervals, with owner TimeSlot windows replacing overlap only."""
    weekday = reservation_date.weekday()
    day_slots = list(
        TimeSlot.objects.filter(
            branch=branch,
            day_of_week=weekday,
            is_active=True,
        ).order_by('start_time')
    )
    virtual = generate_virtual_time_slots(
        branch,
        reservation_date,
        interval_minutes,
        apply_lead_filter=apply_lead_filter,
        min_lead_minutes=min_lead_minutes,
    )
    if not day_slots:
        return virtual

    custom = expand_configured_time_slots(
        day_slots,
        reservation_date,
        apply_lead_filter=apply_lead_filter,
        min_lead_minutes=min_lead_minutes,
        branch=branch,
    )
    merged = list(custom)
    for slot in virtual:
        start = datetime.time.fromisoformat(slot['start_time'])
        if _start_covered_by_time_slot_rows(start, day_slots):
            continue
        merged.append(slot)
    merged.sort(key=lambda item: item['start_time'])
    return merged


def expand_configured_time_slots(
    slot_rows,
    reservation_date,
    *,
    apply_lead_filter=True,
    min_lead_minutes=None,
    branch=None,
):
    """Expand owner-configured TimeSlot windows into bookable intervals."""
    slots = []
    virtual_id = -1
    for row in slot_rows:
        start = _parse_time(row.start_time)
        end = _parse_time(row.end_time)
        if not start or not end:
            continue
        closes_next = bool(getattr(row, 'closes_next_day', False))
        if not closes_next and start >= end:
            continue
        interval = row.slot_duration_minutes or 30
        cursor = datetime.datetime.combine(reservation_date, start)
        if closes_next:
            end_dt = datetime.datetime.combine(
                reservation_date + datetime.timedelta(days=1),
                end,
            )
        else:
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

    if apply_lead_filter:
        # Timezone for "is this slot in the past" comes from the branch record
        # via business_timezone.resolve_business_tz — not a global IST constant.
        from rb.reservation_services import MIN_BOOKING_LEAD_MINUTES, is_reservation_slot_bookable

        lead = MIN_BOOKING_LEAD_MINUTES if min_lead_minutes is None else int(min_lead_minutes)
        slots = [
            slot
            for slot in slots
            if is_reservation_slot_bookable(
                reservation_date,
                datetime.time.fromisoformat(slot['start_time']),
                min_lead_minutes=lead,
                branch=branch,
            )
        ]

    return slots

def _parse_party_size(party_size, *, default=1):
    if party_size is None:
        return default
    try:
        parsed = int(party_size)
        if parsed > 0:
            return parsed
    except (TypeError, ValueError):
        pass
    return default


def _parse_owner_ceiling(value):
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _unassigned_capacity_without_tables(branch, party_size: int) -> int:
    """When a branch has no floor tables, still allow time bookings (table stays optional)."""
    restaurant = getattr(branch, 'restaurant', None)
    seats = getattr(restaurant, 'seating_capacity', None)
    if not seats:
        seats = getattr(branch, 'seating_capacity', None)
    try:
        seats_int = int(seats) if seats is not None else 0
    except (TypeError, ValueError):
        seats_int = 0
    if seats_int > 0:
        return max(1, seats_int // max(1, party_size))
    return DEFAULT_SEED_MAX_CAPACITY


def compute_slot_capacity(
    branch,
    reservation_date,
    reservation_time,
    party_size=None,
    *,
    owner_ceiling=None,
    exclude_id=None,
    duration_minutes=60,
):
    """
    Shared table-based capacity for one date/time (display + create enforcement).

    - Matching uses the same strict→relaxed rules as get_reservation_available_tables.
    - Merge groups count as one bookable unit.
    - Overlapping assigned reservations remove tables; unassigned reservations consume
      one unit each at that slot start time.
    - Optional owner TimeSlot.max_capacity is an additional ceiling only when present
      (never invent a fake 50).
    - If the branch has no floor tables, a seating_capacity / default unit pool is used
      so guests can still book a time (table remains optional).
    """
    from rb.reservation_services import CAPACITY_STATUSES, count_slot_bookings

    effective_party = _parse_party_size(party_size, default=1)
    ceiling = _parse_owner_ceiling(owner_ceiling)

    inventory = get_reservation_available_tables(
        branch,
        reservation_date,
        effective_party,
        reservation_time=None,
    )
    inventory_count = len(inventory)

    available_tables = get_reservation_available_tables(
        branch,
        reservation_date,
        effective_party,
        reservation_time,
        duration_minutes=duration_minutes,
        exclude_id=exclude_id,
    )
    table_remaining = len(available_tables)

    unassigned_qs = Reservation.objects.filter(
        branch_id=branch.id,
        reservation_date=reservation_date,
        reservation_time=reservation_time,
        status__in=CAPACITY_STATUSES,
        table__isnull=True,
    )
    if exclude_id:
        unassigned_qs = unassigned_qs.exclude(pk=exclude_id)
    table_remaining = max(0, table_remaining - unassigned_qs.count())

    booked = count_slot_bookings(
        branch.id,
        reservation_date,
        reservation_time,
        exclude_id=exclude_id,
    )
    if inventory_count == 0:
        # No floor tables yet — guests can still book a time; seating is assigned on arrival.
        fallback_units = _unassigned_capacity_without_tables(branch, effective_party)
        if ceiling is not None:
            fallback_units = min(fallback_units, ceiling)
        remaining = max(0, fallback_units - booked)
        return {
            'remaining_capacity': remaining,
            'max_capacity': fallback_units,
            'inventory_count': 0,
            'table_remaining': remaining,
            'booked_count': min(booked, fallback_units),
            'is_full': remaining <= 0,
            'unavailable_reason': None if remaining > 0 else 'full',
        }
    if ceiling is not None:
        reservation_remaining = max(0, ceiling - booked)
        remaining = min(table_remaining, reservation_remaining)
        max_capacity = min(inventory_count, ceiling)
    else:
        remaining = table_remaining
        max_capacity = inventory_count

    return {
        'remaining_capacity': remaining,
        'max_capacity': max_capacity,
        'inventory_count': inventory_count,
        'table_remaining': table_remaining,
        'booked_count': max(0, max_capacity - remaining),
        'is_full': remaining <= 0,
        # annotate_slots_with_capacity may upgrade 'full' → 'no_seating' when no tables exist.
        'unavailable_reason': None if remaining > 0 else 'full',
    }


def annotate_slots_with_capacity(branch, reservation_date, slots, party_size=None):
    """Attach remaining_capacity via compute_slot_capacity (same math as create)."""
    seating_configured = Table.objects.filter(branch=branch, is_active=True).exists()
    annotated = []
    for slot in slots:
        start_time = datetime.time.fromisoformat(slot['start_time'])
        capacity = compute_slot_capacity(
            branch,
            reservation_date,
            start_time,
            party_size,
            owner_ceiling=slot.get('max_capacity', None),
            duration_minutes=slot.get('slot_duration_minutes') or 60,
        )
        remaining = capacity['remaining_capacity']
        if remaining > 0:
            reason = None
        elif seating_configured:
            reason = 'full'
        elif capacity.get('max_capacity'):
            reason = 'full'
        else:
            reason = 'no_seating'
        annotated.append(
            {
                **slot,
                'booked_count': capacity['booked_count'],
                'remaining_capacity': remaining,
                'is_full': capacity['is_full'],
                'max_capacity': capacity['max_capacity'],
                'unavailable_reason': reason,
                'seating_configured': seating_configured,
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


def _apply_reservation_conflicts(
    branch,
    deduped,
    reservation_date,
    reservation_time,
    duration_minutes,
    *,
    exclude_id=None,
):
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
        if exclude_id:
            reservations = reservations.exclude(pk=exclude_id)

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
    *,
    exclude_id=None,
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
            branch,
            deduped,
            reservation_date,
            reservation_time,
            duration_minutes,
            exclude_id=exclude_id,
        )

    return deduped


def _capacity_unavailable_reason(table, party_size):
    from rb.reservation_serializers import _table_capacity_bounds

    max_cap, min_cap = _table_capacity_bounds(table)
    if party_size > max_cap:
        return f'Too small for party of {party_size}'
    if party_size < min_cap:
        return f'Minimum party size is {min_cap}'
    return None


def get_reservation_tables_with_availability(
    branch,
    reservation_date,
    party_size,
    reservation_time=None,
    duration_minutes=60,
    *,
    exclude_id=None,
):
    """
    All active (deduped) tables annotated with availability for staff assign UI.

    Returns list of dicts: {table, is_available, unavailable_reason}.
    """
    all_active = _dedupe_merge_group_tables(
        list(
            Table.objects.filter(branch=branch, is_active=True)
            .select_related('floor')
            .order_by('floor__display_order', 'table_number')
        )
    )
    available_ids = {
        table.id
        for table in get_reservation_available_tables(
            branch,
            reservation_date,
            party_size,
            reservation_time=reservation_time,
            duration_minutes=duration_minutes,
            exclude_id=exclude_id,
        )
    }

    conflict_blocked = set()
    if reservation_time is not None:
        capacity_ok = [
            table
            for table in all_active
            if _capacity_unavailable_reason(table, party_size) is None
        ]
        after_conflicts = _apply_reservation_conflicts(
            branch,
            capacity_ok,
            reservation_date,
            reservation_time,
            duration_minutes,
            exclude_id=exclude_id,
        )
        after_ids = {table.id for table in after_conflicts}
        conflict_blocked = {table.id for table in capacity_ok if table.id not in after_ids}

    annotated = []
    for table in all_active:
        if table.id in available_ids:
            annotated.append(
                {
                    'table': table,
                    'is_available': True,
                    'unavailable_reason': None,
                }
            )
            continue

        capacity_reason = _capacity_unavailable_reason(table, party_size)
        if capacity_reason:
            reason = capacity_reason
        elif table.id in conflict_blocked:
            reason = 'Already booked at this time'
        elif reservation_time is None:
            reason = 'Select a time to check availability'
        else:
            reason = 'Unavailable for this slot'

        annotated.append(
            {
                'table': table,
                'is_available': False,
                'unavailable_reason': reason,
            }
        )
    return annotated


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


def resolve_branch_operating_hours(branch) -> dict:
    """Branch hours first; fall back to restaurant hours when branch map is empty."""
    hours = branch.operating_hours or {}
    if hours:
        return hours if isinstance(hours, dict) else {}
    restaurant = getattr(branch, 'restaurant', None)
    restaurant_hours = getattr(restaurant, 'operating_hours', None) or {}
    return restaurant_hours if isinstance(restaurant_hours, dict) else {}


def operating_hours_have_seedable_windows(hours_map) -> bool:
    """True when at least one same-day open window can become a TimeSlot row."""
    return any(iter_seedable_time_slot_windows(hours_map))


def iter_seedable_time_slot_windows(hours_map):
    """
    Yield (day_of_week, start_time, end_time, closes_next_day) from operating_hours.

    One window per open day/slot (not hourly rows). Overnight hours keep their
    close time and closes_next_day=True (e.g. Mon 10:00 → Tue 00:00).
    """
    from rb.operating_hours_utils import (
        _day_is_24_hours,
        _iter_flexible_slots,
        _legacy_day_hours,
        resolve_day_hours,
    )

    if not hours_map or not isinstance(hours_map, dict):
        return

    for weekday in range(7):
        day_hours = resolve_day_hours(hours_map, weekday) or {}
        if not day_hours.get('is_open', True):
            continue
        if _day_is_24_hours(day_hours):
            yield weekday, datetime.time(0, 0), datetime.time(23, 59, 59), False
            continue

        slots = day_hours.get('slots')
        if isinstance(slots, list) and slots:
            for open_t, close_t, closes_next in _iter_flexible_slots(day_hours):
                if closes_next:
                    yield weekday, open_t, close_t, True
                elif close_t > open_t:
                    yield weekday, open_t, close_t, False
            continue

        legacy = _legacy_day_hours(day_hours)
        if legacy and legacy['is_open'] and legacy['open'] < legacy['close']:
            yield weekday, legacy['open'], legacy['close'], False


def seed_time_slots_from_operating_hours(branch) -> list:
    """
    Create TimeSlot windows from branch operating hours.

    Raises ValueError with a user-facing message when seeding is not allowed.
    """
    if TimeSlot.objects.filter(branch=branch).exists():
        raise ValueError('Time slots already configured. Clear existing slots before seeding.')

    hours = resolve_branch_operating_hours(branch)
    if not hours:
        raise ValueError('No operating hours found for this branch.')

    windows = list(iter_seedable_time_slot_windows(hours))
    if not windows:
        raise ValueError('No importable windows found in operating hours.')

    created = []
    for day_of_week, start_t, end_t, closes_next in windows:
        created.append(
            TimeSlot.objects.create(
                branch=branch,
                day_of_week=day_of_week,
                start_time=start_t,
                end_time=end_t,
                closes_next_day=closes_next,
                slot_duration_minutes=DEFAULT_SEED_SLOT_DURATION_MINUTES,
                max_capacity=DEFAULT_SEED_MAX_CAPACITY,
                is_active=True,
            )
        )
    return created
