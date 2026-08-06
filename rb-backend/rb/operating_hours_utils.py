"""Parse branch/restaurant operating_hours — legacy single window or multi-slot per day.

Supports explicit overnight slots via closes_next_day and full-day open via is_24_hours.
Legacy single open/close remains same-day-only.
"""

import datetime
import re

from rb.reservation_utils import WEEKDAY_KEYS

TIME_PATTERN = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')

# Legacy registration UI saved abbreviated keys (mon/tue/…); newer paths use full names.
WEEKDAY_ABBREV_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

MINUTES_PER_DAY = 24 * 60
MIN_SLOT_DURATION_MINUTES = 15


def resolve_day_hours(hours_map, weekday):
    """
    Return that weekday's hours dict from an operating_hours map, or None if missing.

    Accepts both full keys (monday) and abbreviated keys (mon), case-insensitive.
    """
    if not hours_map or not isinstance(hours_map, dict):
        return None
    try:
        weekday = int(weekday) % 7
    except (TypeError, ValueError):
        return None

    candidates = (WEEKDAY_KEYS[weekday], WEEKDAY_ABBREV_KEYS[weekday])
    for key in candidates:
        if key in hours_map:
            return hours_map[key]

    lowered = {str(k).strip().lower(): v for k, v in hours_map.items()}
    for key in candidates:
        if key in lowered:
            return lowered[key]
    return None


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


def _truthy(value):
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {'1', 'true', 'yes', 'on'}


def _day_is_24_hours(day_hours):
    return isinstance(day_hours, dict) and _truthy(day_hours.get('is_24_hours'))


def _slot_closes_next_day(slot):
    return isinstance(slot, dict) and _truthy(slot.get('closes_next_day'))


def _legacy_day_hours(day_hours):
    if not isinstance(day_hours, dict):
        return None
    if 'slots' in day_hours and isinstance(day_hours.get('slots'), list):
        return None
    open_t = _parse_time(day_hours.get('open'))
    close_t = _parse_time(day_hours.get('close'))
    if not open_t or not close_t:
        return None
    return {
        'is_open': bool(day_hours.get('is_open', True)),
        'open': open_t,
        'close': close_t,
    }


def _time_to_minutes(value):
    return value.hour * 60 + value.minute


def _slot_duration_minutes(open_t, close_t, closes_next_day):
    open_m = _time_to_minutes(open_t)
    close_m = _time_to_minutes(close_t)
    if closes_next_day:
        return MINUTES_PER_DAY - open_m + close_m
    return close_m - open_m


def _iter_flexible_slots(day_hours):
    """Yield (open_t, close_t, closes_next_day) for valid flexible slots."""
    if not isinstance(day_hours, dict):
        return
    slots = day_hours.get('slots')
    if not isinstance(slots, list):
        return
    for slot in slots:
        if not isinstance(slot, dict):
            continue
        open_t = _parse_time(slot.get('open'))
        close_t = _parse_time(slot.get('close'))
        if not open_t or not close_t:
            continue
        closes_next = _slot_closes_next_day(slot)
        if not closes_next and open_t >= close_t:
            continue
        duration = _slot_duration_minutes(open_t, close_t, closes_next)
        if duration < MIN_SLOT_DURATION_MINUTES or duration >= MINUTES_PER_DAY:
            continue
        yield open_t, close_t, closes_next


def _same_day_windows(day_hours):
    """
    Windows that apply on this calendar day from this day's own slots.
    Same-day: (open, close). Overnight: (open, 23:59:59) portion until midnight.
    """
    if not isinstance(day_hours, dict):
        return []
    if not day_hours.get('is_open', True):
        return []
    if _day_is_24_hours(day_hours):
        return [(datetime.time(0, 0), datetime.time(23, 59, 59))]

    slots = day_hours.get('slots')
    if isinstance(slots, list) and slots:
        windows = []
        for open_t, close_t, closes_next in _iter_flexible_slots(day_hours):
            if closes_next:
                windows.append((open_t, datetime.time(23, 59, 59)))
            else:
                windows.append((open_t, close_t))
        return windows

    legacy = _legacy_day_hours(day_hours)
    if legacy and legacy['is_open'] and legacy['open'] < legacy['close']:
        return [(legacy['open'], legacy['close'])]
    return []


def _spill_windows_from_previous(previous_day_hours):
    """Early-morning windows on 'today' from yesterday's closes_next_day slots."""
    if not isinstance(previous_day_hours, dict):
        return []
    if not previous_day_hours.get('is_open', True):
        return []
    if _day_is_24_hours(previous_day_hours):
        return [(datetime.time(0, 0), datetime.time(23, 59, 59))]

    windows = []
    for _open_t, close_t, closes_next in _iter_flexible_slots(previous_day_hours):
        if closes_next:
            windows.append((datetime.time(0, 0), close_t))
    return windows


def _slot_windows(day_hours):
    """Backward-compatible same-day windows only (no previous-day spill)."""
    return _same_day_windows(day_hours)


def day_is_open_now(day_hours, now_time):
    for open_t, close_t in _same_day_windows(day_hours):
        if open_t <= now_time <= close_t:
            return True
    return False


def previous_day_spill_is_open_now(previous_day_hours, now_time):
    for open_t, close_t in _spill_windows_from_previous(previous_day_hours):
        if open_t <= now_time <= close_t:
            return True
    return False


def is_open_now(hours_map, now=None):
    if not hours_map:
        return True

    from django.utils import timezone

    local_now = now or timezone.localtime()
    weekday = local_now.weekday()
    now_time = local_now.time()

    day_hours = resolve_day_hours(hours_map, weekday)
    if day_hours is None:
        return True

    if isinstance(day_hours, dict) and day_hours.get('is_open', True) and _day_is_24_hours(day_hours):
        return True

    if day_is_open_now(day_hours, now_time):
        return True

    previous = resolve_day_hours(hours_map, (weekday - 1) % 7)
    if previous is not None and previous_day_spill_is_open_now(previous, now_time):
        return True

    # Preserve prior behavior for empty/malformed day entries.
    if not _same_day_windows(day_hours) and not _spill_windows_from_previous(previous or {}):
        return not isinstance(day_hours, dict) or day_hours.get('is_open', True)

    return False


def iter_day_intervals(day_hours, reservation_date, interval_minutes=30, previous_day_hours=None):
    """
    Virtual reservation intervals for reservation_date.
    Includes previous-day overnight spill into the early morning of this date.
    Overnight slots on this day only generate until midnight (spill appears on next date).
    """
    windows = list(_spill_windows_from_previous(previous_day_hours))
    windows.extend(_same_day_windows(day_hours))
    if not windows:
        return []

    # Deduplicate / merge lightly by sorting
    windows = sorted(set(windows), key=lambda w: (w[0], w[1]))

    slots = []
    virtual_id = -1
    for open_t, close_t in windows:
        cursor = datetime.datetime.combine(reservation_date, open_t)
        end = datetime.datetime.combine(reservation_date, close_t)
        # Inclusive close at 23:59:59 — allow last interval to end at/before end
        while cursor + datetime.timedelta(minutes=interval_minutes) <= end + datetime.timedelta(seconds=1):
            slot_end = cursor + datetime.timedelta(minutes=interval_minutes)
            if slot_end.date() != reservation_date:
                break
            slots.append((virtual_id, cursor.time(), slot_end.time()))
            virtual_id -= 1
            cursor = slot_end
    return slots


def validate_operating_hours_payload(value):
    if value is None:
        return value
    if not isinstance(value, dict):
        raise ValueError('Operating hours must be an object.')

    errors = {}
    for day, day_hours in value.items():
        if day not in WEEKDAY_KEYS:
            errors[day] = 'Invalid day key.'
            continue
        if not isinstance(day_hours, dict):
            errors[day] = 'Day hours must be an object.'
            continue

        day_errors = {}
        is_open = bool(day_hours.get('is_open', True))
        is_24 = _day_is_24_hours(day_hours)
        slots = day_hours.get('slots')

        if isinstance(slots, list) or is_24:
            if is_open and is_24:
                # 24h days skip open/close slot validation.
                pass
            elif is_open and (not isinstance(slots, list) or not slots):
                day_errors['slots'] = 'Add at least one time slot or mark the day closed.'
            if isinstance(slots, list) and not is_24:
                for index, slot in enumerate(slots):
                    if not isinstance(slot, dict):
                        day_errors[f'slots[{index}]'] = 'Invalid slot.'
                        continue
                    open_raw = str(slot.get('open', '')).strip()
                    close_raw = str(slot.get('close', '')).strip()
                    if not TIME_PATTERN.match(open_raw):
                        day_errors[f'slots[{index}].open'] = 'Must be in HH:MM format.'
                    if not TIME_PATTERN.match(close_raw):
                        day_errors[f'slots[{index}].close'] = 'Must be in HH:MM format.'
                    open_t = _parse_time(open_raw)
                    close_t = _parse_time(close_raw)
                    closes_next = _slot_closes_next_day(slot)
                    if open_t and close_t:
                        if not closes_next and open_t >= close_t:
                            day_errors[f'slots[{index}]'] = (
                                'Close time must be after open time '
                                '(enable closes_next_day for overnight hours).'
                            )
                        else:
                            duration = _slot_duration_minutes(open_t, close_t, closes_next)
                            if duration < MIN_SLOT_DURATION_MINUTES:
                                day_errors[f'slots[{index}]'] = (
                                    f'Each slot must be at least {MIN_SLOT_DURATION_MINUTES} minutes.'
                                )
                            elif closes_next and duration >= MINUTES_PER_DAY:
                                day_errors[f'slots[{index}]'] = (
                                    'Overnight slots must be shorter than 24 hours '
                                    '(use is_24_hours for a full day).'
                                )
        else:
            for field in ('open', 'close'):
                if field in day_hours:
                    time_value = str(day_hours[field]).strip()
                    if not TIME_PATTERN.match(time_value):
                        day_errors[field] = 'Must be in HH:MM format.'
            if 'is_open' in day_hours and not isinstance(day_hours['is_open'], bool):
                day_errors['is_open'] = 'Must be a boolean.'
            if is_open:
                open_raw = str(day_hours.get('open', '')).strip()
                close_raw = str(day_hours.get('close', '')).strip()
                open_t = _parse_time(open_raw)
                close_t = _parse_time(close_raw)
                # Legacy path: same-day only.
                if open_t and close_t and open_t >= close_t:
                    day_errors['close'] = (
                        f'{day}: closing time must be after opening time.'
                    )

        if day_errors:
            errors[day] = day_errors

    if errors:
        raise ValueError(errors)
    return value
