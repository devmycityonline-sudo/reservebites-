import datetime
import zoneinfo
from types import SimpleNamespace

from django.test import SimpleTestCase

from rb.offer_schedule_utils import offer_is_active_now


def _offer(**kwargs):
    defaults = {
        'is_active': True,
        'schedule': {},
        'start_date': None,
        'end_date': None,
        'all_day': True,
    }
    defaults.update(kwargs)
    return SimpleNamespace(**defaults)


class OfferScheduleUtilsTests(SimpleTestCase):
    IST = zoneinfo.ZoneInfo('Asia/Kolkata')

    def _dt(self, year, month, day, hour=12, minute=0):
        return datetime.datetime(year, month, day, hour, minute, tzinfo=self.IST)

    def test_inactive_offer_returns_false(self):
        offer = _offer(
            is_active=False,
            schedule={'mode': 'always_on', 'timezone': 'Asia/Kolkata'},
        )
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9)))

    def test_always_on_without_bounds(self):
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'date_range': {'start': None, 'end': None},
                'all_day': True,
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 9)))

    def test_always_on_respects_start_bound(self):
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'date_range': {'start': '2026-07-10T00:00:00+05:30', 'end': None},
                'all_day': True,
            }
        )
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9, 23, 59)))
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 10, 0, 0)))

    def test_date_range_within_bounds(self):
        offer = _offer(
            schedule={
                'mode': 'date_range',
                'timezone': 'Asia/Kolkata',
                'date_range': {
                    'start': '2026-07-01T00:00:00+05:30',
                    'end': '2026-07-31T23:59:59+05:30',
                },
                'all_day': True,
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 15)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 8, 1)))

    def test_date_range_before_start(self):
        offer = _offer(
            schedule={
                'mode': 'date_range',
                'timezone': 'Asia/Kolkata',
                'date_range': {
                    'start': '2026-07-10T10:00:00+05:30',
                    'end': '2026-07-31T23:59:59+05:30',
                },
                'all_day': True,
            }
        )
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 10, 9, 59)))

    def test_single_dates_match(self):
        offer = _offer(
            schedule={
                'mode': 'single_dates',
                'timezone': 'Asia/Kolkata',
                'specific_dates': ['2026-10-24', '2026-12-25'],
                'all_day': True,
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 10, 24)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 10, 25)))

    def test_days_of_week_match(self):
        # 2026-07-08 is Wednesday
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': ['wednesday'],
                'all_day': True,
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 8)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9)))  # Thursday

    def test_days_of_week_empty_means_every_day(self):
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': [],
                'all_day': True,
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 8)))
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 9)))

    def test_time_window_inclusive_boundaries(self):
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'all_day': False,
                'time_windows': [{'start': '18:00', 'end': '21:00'}],
            }
        )
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9, 17, 59)))
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 9, 18, 0)))
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 9, 21, 0)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9, 21, 1)))

    def test_all_day_skips_time_windows(self):
        offer = _offer(
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'all_day': True,
                'time_windows': [{'start': '18:00', 'end': '21:00'}],
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 9, 12, 0)))

    def test_combined_date_range_weekday_and_time_window(self):
        # 2026-07-08 is Wednesday
        offer = _offer(
            schedule={
                'mode': 'date_range',
                'timezone': 'Asia/Kolkata',
                'date_range': {
                    'start': '2026-07-01T00:00:00+05:30',
                    'end': '2026-07-31T23:59:59+05:30',
                },
                'days_of_week': ['wednesday'],
                'all_day': False,
                'time_windows': [{'start': '18:00', 'end': '21:00'}],
            }
        )
        self.assertTrue(offer_is_active_now(offer, self._dt(2026, 7, 8, 19, 0)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 8, 12, 0)))
        self.assertFalse(offer_is_active_now(offer, self._dt(2026, 7, 9, 19, 0)))  # Thursday

    def test_legacy_fallback_when_schedule_empty(self):
        start = datetime.datetime(2026, 7, 1, 0, 0, tzinfo=datetime.timezone.utc)
        end = datetime.datetime(2026, 7, 31, 23, 59, tzinfo=datetime.timezone.utc)
        offer = _offer(
            schedule={},
            start_date=start,
            end_date=end,
            all_day=True,
        )
        self.assertTrue(
            offer_is_active_now(offer, datetime.datetime(2026, 7, 15, 12, 0, tzinfo=self.IST))
        )
        self.assertFalse(
            offer_is_active_now(offer, datetime.datetime(2026, 8, 1, 12, 0, tzinfo=self.IST))
        )
