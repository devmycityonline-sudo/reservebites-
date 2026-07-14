"""Offer validity schedule evaluation — mirrors operating_hours_utils conventions."""

from __future__ import annotations

import datetime
import zoneinfo

from django.conf import settings
from django.utils import timezone

from rb.operating_hours_utils import TIME_PATTERN, _parse_time
from rb.reservation_utils import WEEKDAY_KEYS, WEEKDAY_LABELS

DEFAULT_OFFER_SCHEDULE_TIMEZONE = 'Asia/Kolkata'
WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']


def _resolve_schedule_timezone(schedule: dict) -> zoneinfo.ZoneInfo:
    tz_name = (schedule or {}).get('timezone') or settings.TIME_ZONE
    try:
        return zoneinfo.ZoneInfo(str(tz_name))
    except zoneinfo.ZoneInfoNotFoundError:
        return zoneinfo.ZoneInfo(settings.TIME_ZONE)


def _parse_datetime(value) -> datetime.datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime.datetime):
        parsed = value
    else:
        text = str(value).strip()
        if not text:
            return None
        if text.endswith('Z'):
            text = f'{text[:-1]}+00:00'
        try:
            parsed = datetime.datetime.fromisoformat(text)
        except ValueError:
            return None
    if timezone.is_naive(parsed):
        return timezone.make_aware(parsed, datetime.timezone.utc)
    return parsed


def _local_now(now: datetime.datetime | None, tz: zoneinfo.ZoneInfo) -> datetime.datetime:
    current = now or timezone.now()
    if timezone.is_naive(current):
        current = timezone.make_aware(current, datetime.timezone.utc)
    return current.astimezone(tz)


def schedule_from_legacy_offer(offer) -> dict:
    """Build a schedule blob from legacy start_date/end_date/all_day columns."""
    start = getattr(offer, 'start_date', None)
    end = getattr(offer, 'end_date', None)
    return {
        'mode': 'date_range',
        'timezone': DEFAULT_OFFER_SCHEDULE_TIMEZONE,
        'date_range': {
            'start': start.isoformat() if start else None,
            'end': end.isoformat() if end else None,
        },
        'specific_dates': [],
        'days_of_week': [],
        'all_day': bool(getattr(offer, 'all_day', True)),
        'time_windows': [],
    }


def effective_offer_schedule(offer) -> dict:
    schedule = getattr(offer, 'schedule', None) or {}
    if isinstance(schedule, dict) and schedule:
        return schedule
    return schedule_from_legacy_offer(offer)


def _time_in_windows(now_time: datetime.time, time_windows: list) -> bool:
    if not time_windows:
        return True
    for window in time_windows:
        if not isinstance(window, dict):
            continue
        open_t = _parse_time(window.get('start'))
        close_t = _parse_time(window.get('end'))
        if open_t and close_t and open_t <= now_time <= close_t:
            return True
    return False


def _passes_date_range(local_now: datetime.datetime, schedule: dict) -> bool:
    mode = schedule.get('mode') or 'date_range'
    date_range = schedule.get('date_range') or {}
    start = _parse_datetime(date_range.get('start'))
    end = _parse_datetime(date_range.get('end'))

    if mode == 'always_on':
        if start and local_now < start.astimezone(local_now.tzinfo):
            return False
        if end and local_now > end.astimezone(local_now.tzinfo):
            return False
        return True

    if mode == 'single_dates':
        specific_dates = schedule.get('specific_dates') or []
        if not specific_dates:
            return False
        today = local_now.date().isoformat()
        return today in {str(entry).strip() for entry in specific_dates}

    # date_range (default)
    if start and local_now < start.astimezone(local_now.tzinfo):
        return False
    if end and local_now > end.astimezone(local_now.tzinfo):
        return False
    return True


def _passes_days_of_week(local_now: datetime.datetime, schedule: dict) -> bool:
    days_of_week = schedule.get('days_of_week') or []
    if not days_of_week:
        return True
    day_key = WEEKDAY_KEYS[local_now.weekday()]
    normalized = {str(day).strip().lower() for day in days_of_week}
    return day_key in normalized


def _passes_time_windows(local_now: datetime.datetime, schedule: dict) -> bool:
    if schedule.get('all_day', True):
        return True
    time_windows = schedule.get('time_windows') or []
    if not time_windows:
        return False
    return _time_in_windows(local_now.time(), time_windows)


def filter_offers_active_now(offers, now: datetime.datetime | None = None) -> list:
    """Keep offers whose schedule is active at the given moment (Python-side filter)."""
    current = now if now is not None else timezone.now()
    return [offer for offer in offers if offer_is_active_now(offer, current)]


def offer_is_active_now(offer, now: datetime.datetime | None = None) -> bool:
    """
    Return whether an offer is active at the given moment based on is_active and schedule.

    Schedule evaluation order:
    1. is_active flag
    2. mode/date_range or single_dates bounds
    3. days_of_week (empty = every day)
    4. time_windows when all_day is false
    """
    if not getattr(offer, 'is_active', False):
        return False

    schedule = effective_offer_schedule(offer)
    tz = _resolve_schedule_timezone(schedule)
    local_now = _local_now(now, tz)

    if not _passes_date_range(local_now, schedule):
        return False
    if not _passes_days_of_week(local_now, schedule):
        return False
    if not _passes_time_windows(local_now, schedule):
        return False
    return True


def _weekday_short_label(day_key: str) -> str:
    try:
        return WEEKDAY_SHORT[WEEKDAY_KEYS.index(str(day_key).strip().lower())]
    except ValueError:
        return str(day_key).title()[:3]


def _weekday_display_label(day_key: str) -> str:
    try:
        return WEEKDAY_LABELS[WEEKDAY_KEYS.index(str(day_key).strip().lower())]
    except ValueError:
        return str(day_key).title()


def _sort_weekdays_for_display(day_keys: list) -> list:
    normalized = {str(day).strip().lower() for day in day_keys}
    ordered = [day for day in WEEKDAY_KEYS if day in normalized]
    extras = [
        str(day).strip().lower()
        for day in day_keys
        if str(day).strip().lower() not in WEEKDAY_KEYS
    ]
    return ordered + extras


def _format_allowed_days_message(day_keys: list) -> str:
    sorted_keys = _sort_weekdays_for_display(day_keys)
    labels = [_weekday_display_label(day) for day in sorted_keys]
    if not labels:
        return "This offer isn't available right now."
    if len(labels) == 1:
        return f'This offer is only available on {labels[0]}s.'
    if len(labels) == 2:
        return f'This offer is only available on {labels[0]}s and {labels[1]}s.'
    return f"This offer is only available on {', '.join(labels[:-1])}, and {labels[-1]}s."


def get_offer_schedule_failure(offer, now: datetime.datetime | None = None) -> dict | None:
    """
    Return a structured failure when an offer is outside its active schedule.

    Keys: reason, message, plus optional metadata (allowed_days, start_time, end_time, ...).
    """
    if not getattr(offer, 'is_active', False):
        return {
            'reason': 'not_live',
            'message': 'This offer is not currently active.',
        }

    schedule = effective_offer_schedule(offer)
    tz = _resolve_schedule_timezone(schedule)
    local_now = _local_now(now, tz)

    if not _passes_date_range(local_now, schedule):
        mode = schedule.get('mode') or 'date_range'
        if mode == 'single_dates':
            return {
                'reason': 'date_restricted',
                'message': "This offer isn't available on today's date.",
            }

        date_range = schedule.get('date_range') or {}
        start = _parse_datetime(date_range.get('start'))
        end = _parse_datetime(date_range.get('end'))
        if end and local_now > end.astimezone(local_now.tzinfo):
            return {
                'reason': 'expired',
                'message': 'This offer has expired.',
            }
        if start and local_now < start.astimezone(local_now.tzinfo):
            return {
                'reason': 'not_live',
                'message': 'This offer is not currently active.',
            }
        return {
            'reason': 'expired',
            'message': 'This offer has expired.',
        }

    if not _passes_days_of_week(local_now, schedule):
        day_keys = schedule.get('days_of_week') or []
        sorted_day_keys = _sort_weekdays_for_display(day_keys)
        allowed_days = [_weekday_short_label(day) for day in sorted_day_keys]
        return {
            'reason': 'weekday_restricted',
            'message': _format_allowed_days_message(sorted_day_keys),
            'allowed_days': allowed_days,
        }

    if not _passes_time_windows(local_now, schedule):
        time_windows = schedule.get('time_windows') or []
        if time_windows:
            first_window = time_windows[0]
            start_time = str(first_window.get('start', '')).strip()
            end_time = str(first_window.get('end', '')).strip()
            if start_time and end_time:
                message = (
                    f'This offer is only available between {start_time} and {end_time}.'
                )
            else:
                message = "This offer isn't available at this time."
            payload = {
                'reason': 'time_window_restricted',
                'message': message,
                'start_time': start_time,
                'end_time': end_time,
            }
            if len(time_windows) > 1:
                payload['time_windows'] = time_windows
            return payload
        return {
            'reason': 'time_window_restricted',
            'message': "This offer isn't available at this time.",
        }

    return None


def summarize_offer_schedule_restriction(
    offer,
    now: datetime.datetime | None = None,
    branch_id: int | None = None,
) -> str | None:
    """
    Brief owner-table hint when an offer is active in date range but hidden by schedule.
    Returns None when inactive/expired, always-on, or currently showing.
    """
    from rb.offer_services import get_offer_status, get_offer_status_for_branch

    status = (
        get_offer_status_for_branch(offer, branch_id)
        if branch_id is not None
        else get_offer_status(offer)
    )
    if status != 'active':
        return None
    if offer_is_active_now(offer, now):
        return None

    failure = get_offer_schedule_failure(offer, now)
    if not failure:
        return None

    reason = failure.get('reason')
    if reason == 'weekday_restricted':
        allowed = failure.get('allowed_days') or []
        if not allowed:
            schedule = effective_offer_schedule(offer)
            day_keys = _sort_weekdays_for_display(schedule.get('days_of_week') or [])
            allowed = [_weekday_short_label(day) for day in day_keys]
        if not allowed:
            return None
        if len(allowed) == 1:
            return f'{allowed[0]} only'
        return f'{" / ".join(allowed)} only'

    if reason == 'time_window_restricted':
        start = (failure.get('start_time') or '').strip()
        end = (failure.get('end_time') or '').strip()
        if start and end:
            return f'{start}-{end} only'
        return 'Time restricted'

    return None


def validate_offer_schedule_payload(value) -> dict:
    """Validate offer schedule JSON shape (for future serializer use)."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError('Schedule must be an object.')

    mode = value.get('mode') or 'date_range'
    if mode not in {'always_on', 'date_range', 'single_dates'}:
        raise ValueError('Invalid schedule mode.')

    days_of_week = value.get('days_of_week') or []
    for day in days_of_week:
        if str(day).strip().lower() not in WEEKDAY_KEYS:
            raise ValueError(f'Invalid day_of_week: {day}')

    time_windows = value.get('time_windows') or []
    for index, window in enumerate(time_windows):
        if not isinstance(window, dict):
            raise ValueError(f'time_windows[{index}] must be an object.')
        start_raw = str(window.get('start', '')).strip()
        end_raw = str(window.get('end', '')).strip()
        if not TIME_PATTERN.match(start_raw):
            raise ValueError(f'time_windows[{index}].start must be HH:MM.')
        if not TIME_PATTERN.match(end_raw):
            raise ValueError(f'time_windows[{index}].end must be HH:MM.')
        open_t = _parse_time(start_raw)
        close_t = _parse_time(end_raw)
        if open_t and close_t and open_t >= close_t:
            raise ValueError(f'time_windows[{index}] end must be after start.')

    specific_dates = value.get('specific_dates') or []
    for entry in specific_dates:
        try:
            datetime.date.fromisoformat(str(entry).strip())
        except ValueError as exc:
            raise ValueError(f'Invalid specific_dates entry: {entry}') from exc

    return value
