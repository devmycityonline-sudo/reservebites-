"""Restaurant-local calendar-day helpers for timestamp filters.

Django TIME_ZONE is UTC, but date pickers and restaurant ops use a business
timezone (default Asia/Kolkata). Prefer half-open datetime bounds over
``created_at__date`` (which uses UTC).

Reservation slot availability also uses this module — timezone comes from
``resolve_business_tz(branch=...)`` (branch/restaurant field when present,
else ``BUSINESS_TZ``), not a hard-coded constant in reservation code.
"""

from __future__ import annotations

import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db.models import Q, QuerySet
from django.utils import timezone

BUSINESS_TZ = ZoneInfo('Asia/Kolkata')
BUSINESS_TZ_NAME = 'Asia/Kolkata'


def resolve_business_tz(branch=None, restaurant=None) -> ZoneInfo:
    """
    Resolve the IANA timezone for restaurant-local wall-clock logic.

    Looks for ``timezone`` / ``business_timezone`` on branch then restaurant
    when those fields exist. India deployments without a field keep
    Asia/Kolkata (identical to historical hard-coded IST).
    """
    for obj in (
        branch,
        restaurant,
        getattr(branch, 'restaurant', None) if branch is not None else None,
    ):
        if obj is None:
            continue
        raw = (
            getattr(obj, 'timezone', None)
            or getattr(obj, 'business_timezone', None)
            or ''
        )
        name = str(raw).strip()
        if not name:
            continue
        try:
            return ZoneInfo(name)
        except (ZoneInfoNotFoundError, KeyError, ValueError):
            continue
    return BUSINESS_TZ


def business_tz_name(branch=None, restaurant=None) -> str:
    """IANA name for API payloads / frontend Intl formatting."""
    tz = resolve_business_tz(branch=branch, restaurant=restaurant)
    key = getattr(tz, 'key', None)
    return key or BUSINESS_TZ_NAME


def business_local_now(now: datetime.datetime | None = None) -> datetime.datetime:
    current = now or timezone.now()
    if timezone.is_naive(current):
        current = timezone.make_aware(current, datetime.timezone.utc)
    return current.astimezone(BUSINESS_TZ)


def business_local_now_for(
    *,
    branch=None,
    restaurant=None,
    now: datetime.datetime | None = None,
) -> datetime.datetime:
    """Like business_local_now, but using resolve_business_tz(branch/restaurant)."""
    current = now or timezone.now()
    if timezone.is_naive(current):
        current = timezone.make_aware(current, datetime.timezone.utc)
    return current.astimezone(resolve_business_tz(branch=branch, restaurant=restaurant))


def combine_business_datetime(
    day: datetime.date,
    clock: datetime.time,
    *,
    branch=None,
    restaurant=None,
) -> datetime.datetime:
    """Attach branch/restaurant business TZ to a naive calendar date + clock time."""
    tz = resolve_business_tz(branch=branch, restaurant=restaurant)
    return datetime.datetime.combine(day, clock, tzinfo=tz)


def business_localdate(now: datetime.datetime | None = None) -> datetime.date:
    return business_local_now(now).date()


def business_day_bounds(day: datetime.date) -> tuple[datetime.datetime, datetime.datetime]:
    """Inclusive start / exclusive end of an Asia/Kolkata calendar day (aware)."""
    start = datetime.datetime.combine(day, datetime.time.min, tzinfo=BUSINESS_TZ)
    end = start + datetime.timedelta(days=1)
    return start, end


def q_on_business_date(field: str, day: datetime.date) -> Q:
    start, end = business_day_bounds(day)
    return Q(**{f'{field}__gte': start, f'{field}__lt': end})


def filter_on_business_date(qs: QuerySet, field: str, day: datetime.date) -> QuerySet:
    return qs.filter(q_on_business_date(field, day))


def filter_on_business_date_range(
    qs: QuerySet,
    field: str,
    *,
    date_from: datetime.date | None = None,
    date_to: datetime.date | None = None,
) -> QuerySet:
    if date_from is not None:
        start, _ = business_day_bounds(date_from)
        qs = qs.filter(**{f'{field}__gte': start})
    if date_to is not None:
        _, end = business_day_bounds(date_to)
        qs = qs.filter(**{f'{field}__lt': end})
    return qs
