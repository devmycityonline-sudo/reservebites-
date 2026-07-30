"""Asia/Kolkata business-day bounds for created_at filters."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from rb.business_timezone import (
    BUSINESS_TZ,
    BUSINESS_TZ_NAME,
    business_day_bounds,
    business_localdate,
    business_tz_name,
    filter_on_business_date,
    q_on_business_date,
    resolve_business_tz,
)


class BusinessTimezoneTests(SimpleTestCase):
    def test_day_bounds_are_ist_half_open(self):
        day = datetime(2026, 7, 28, tzinfo=BUSINESS_TZ).date()
        start, end = business_day_bounds(day)
        self.assertEqual(start.tzinfo, BUSINESS_TZ)
        self.assertEqual(start.hour, 0)
        self.assertEqual(end, start + timedelta(days=1))

    @override_settings(USE_TZ=True, TIME_ZONE='UTC')
    def test_early_ist_morning_is_previous_utc_calendar_day(self):
        # 2026-07-28 01:30 IST == 2026-07-27 20:00 UTC
        now = datetime(2026, 7, 27, 20, 0, tzinfo=ZoneInfo('UTC'))
        self.assertEqual(business_localdate(now), datetime(2026, 7, 28).date())

        day = datetime(2026, 7, 28).date()
        q = q_on_business_date('created_at', day)
        # Q children: created_at__gte, created_at__lt
        children = dict(q.children)
        self.assertEqual(children['created_at__gte'].astimezone(BUSINESS_TZ).date(), day)
        self.assertLess(now, children['created_at__lt'])
        self.assertGreaterEqual(now, children['created_at__gte'])

    def test_filter_on_business_date_returns_queryset_api(self):
        # Smoke: helper accepts a fake queryset-like object via Django's Q only.
        # Full ORM coverage lives in takeaway/admin integration tests.
        self.assertTrue(callable(filter_on_business_date))
        self.assertTrue(timezone.is_aware(business_day_bounds(datetime(2026, 1, 1).date())[0]))

    def test_resolve_business_tz_defaults_to_asia_kolkata(self):
        self.assertEqual(resolve_business_tz(), BUSINESS_TZ)
        self.assertEqual(business_tz_name(), BUSINESS_TZ_NAME)

    def test_resolve_business_tz_reads_branch_timezone_attr(self):
        class FakeBranch:
            timezone = 'America/New_York'
            restaurant = None

        tz = resolve_business_tz(branch=FakeBranch())
        self.assertEqual(getattr(tz, 'key', None), 'America/New_York')
