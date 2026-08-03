"""Parse branch/restaurant operating_hours — legacy single window or multi-slot per day."""

import datetime
import re

from rb.reservation_utils import WEEKDAY_KEYS

TIME_PATTERN = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')

# Legacy registration UI saved abbreviated keys (mon/tue/…); newer paths use full names.
WEEKDAY_ABBREV_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']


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


def _slot_windows(day_hours):
    if not isinstance(day_hours, dict):
        return []
    if not day_hours.get('is_open', True):
        return []

    slots = day_hours.get('slots')
    if isinstance(slots, list) and slots:
        windows = []
        for slot in slots:
            if not isinstance(slot, dict):
                continue
            open_t = _parse_time(slot.get('open'))
            close_t = _parse_time(slot.get('close'))
            if open_t and close_t and open_t < close_t:
                windows.append((open_t, close_t))
        return windows

    legacy = _legacy_day_hours(day_hours)
    if legacy and legacy['is_open']:
        return [(legacy['open'], legacy['close'])]
    return []


def day_is_open_now(day_hours, now_time):
    for open_t, close_t in _slot_windows(day_hours):
        if open_t <= now_time <= close_t:
            return True
    return False


def is_open_now(hours_map, now=None):
    if not hours_map:
        return True

    from django.utils import timezone

    local_now = now or timezone.localtime()
    day_hours = resolve_day_hours(hours_map, local_now.weekday())
    if day_hours is None:
        return True
    if not _slot_windows(day_hours):
        return not isinstance(day_hours, dict) or day_hours.get('is_open', True)
    return day_is_open_now(day_hours, local_now.time())


def iter_day_intervals(day_hours, reservation_date, interval_minutes=30):
    windows = _slot_windows(day_hours)
    if not windows:
        return []

    slots = []
    virtual_id = -1
    for open_t, close_t in windows:
        cursor = datetime.datetime.combine(reservation_date, open_t)
        end = datetime.datetime.combine(reservation_date, close_t)
        while cursor + datetime.timedelta(minutes=interval_minutes) <= end:
            slot_end = cursor + datetime.timedelta(minutes=interval_minutes)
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
        slots = day_hours.get('slots')

        if isinstance(slots, list):
            if is_open and not slots:
                day_errors['slots'] = 'Add at least one time slot or mark the day closed.'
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
                if open_t and close_t and open_t >= close_t:
                    day_errors[f'slots[{index}]'] = 'Close time must be after open time.'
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
                if open_t and close_t and open_t >= close_t:
                    day_errors['close'] = (
                        f'{day}: closing time must be after opening time.'
                    )

        if day_errors:
            errors[day] = day_errors

    if errors:
        raise ValueError(errors)
    return value
