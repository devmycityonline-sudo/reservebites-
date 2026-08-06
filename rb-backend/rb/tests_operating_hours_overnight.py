"""Tests for overnight / 24-hour operating hours helpers."""

from datetime import date, datetime, time, timezone as dt_timezone
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase

from rb.operating_hours_utils import (
    is_open_now,
    iter_day_intervals,
    validate_operating_hours_payload,
)

IST = ZoneInfo('Asia/Kolkata')


def _dt(year, month, day, hour, minute=0):
    return datetime(year, month, day, hour, minute, tzinfo=IST)


class OvernightOperatingHoursTests(SimpleTestCase):
    def test_friday_overnight_open_on_saturday_morning(self):
        hours = {
            'friday': {
                'is_open': True,
                'slots': [{'open': '18:00', 'close': '02:00', 'closes_next_day': True}],
            },
            'saturday': {'is_open': False, 'slots': []},
        }
        # Saturday 01:00 IST — still within Friday overnight
        self.assertTrue(is_open_now(hours, _dt(2026, 8, 8, 1, 0)))  # Sat
        # Saturday 03:00 — after spill ended
        self.assertFalse(is_open_now(hours, _dt(2026, 8, 8, 3, 0)))
        # Friday 20:00 — within Friday evening portion
        self.assertTrue(is_open_now(hours, _dt(2026, 8, 7, 20, 0)))  # Fri

    def test_sunday_overnight_wraps_to_monday(self):
        hours = {
            'sunday': {
                'is_open': True,
                'slots': [{'open': '22:00', 'close': '02:00', 'closes_next_day': True}],
            },
            'monday': {'is_open': False, 'slots': []},
        }
        self.assertTrue(is_open_now(hours, _dt(2026, 8, 10, 1, 0)))  # Mon
        self.assertFalse(is_open_now(hours, _dt(2026, 8, 10, 3, 0)))

    def test_is_24_hours_open_all_day(self):
        hours = {
            'monday': {'is_open': True, 'is_24_hours': True, 'slots': []},
        }
        self.assertTrue(is_open_now(hours, _dt(2026, 8, 3, 3, 0)))  # Mon 03:00
        self.assertTrue(is_open_now(hours, _dt(2026, 8, 3, 23, 0)))

    def test_validate_allows_overnight_with_flag(self):
        payload = {
            'friday': {
                'is_open': True,
                'slots': [{'open': '18:00', 'close': '02:00', 'closes_next_day': True}],
            }
        }
        self.assertEqual(validate_operating_hours_payload(payload), payload)

    def test_validate_rejects_overnight_without_flag(self):
        payload = {
            'friday': {
                'is_open': True,
                'slots': [{'open': '18:00', 'close': '02:00'}],
            }
        }
        with self.assertRaises(ValueError):
            validate_operating_hours_payload(payload)

    def test_validate_allows_24_hours_without_slots(self):
        payload = {
            'monday': {'is_open': True, 'is_24_hours': True, 'slots': []},
        }
        self.assertEqual(validate_operating_hours_payload(payload), payload)

    def test_legacy_still_same_day_only(self):
        payload = {
            'monday': {'is_open': True, 'open': '22:00', 'close': '02:00'},
        }
        with self.assertRaises(ValueError):
            validate_operating_hours_payload(payload)

    def test_iter_day_intervals_includes_previous_spill(self):
        friday = {
            'is_open': True,
            'slots': [{'open': '18:00', 'close': '02:00', 'closes_next_day': True}],
        }
        saturday = {'is_open': True, 'slots': [{'open': '10:00', 'close': '22:00'}]}
        sat = date(2026, 8, 8)
        intervals = iter_day_intervals(saturday, sat, 30, previous_day_hours=friday)
        starts = [start for _, start, _ in intervals]
        self.assertTrue(any(s == time(0, 0) for s in starts))
        self.assertTrue(any(s == time(10, 0) for s in starts))
        # Spill ends at 02:00 — last spill slot starts at 01:30
        self.assertTrue(any(s == time(1, 30) for s in starts))
        self.assertFalse(any(s == time(2, 0) for s in starts))
