"""Validate the version-controlled deploy/crontab schedule."""

from __future__ import annotations

import re
from pathlib import Path

from django.test import SimpleTestCase

REPO_ROOT = Path(__file__).resolve().parents[2]
CRONTAB_PATH = REPO_ROOT / 'deploy' / 'crontab'

# minute hour dom month dow — allows */N and ranges
_CRON_FIELD = r'(?:\*(?:/\d+)?|\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)'
_CRON_SCHEDULE = re.compile(
    rf'^{_CRON_FIELD}\s+{_CRON_FIELD}\s+{_CRON_FIELD}\s+{_CRON_FIELD}\s+{_CRON_FIELD}\s+\S'
)


class DeployCrontabTests(SimpleTestCase):
    def test_crontab_file_exists(self):
        self.assertTrue(CRONTAB_PATH.is_file(), f'Missing {CRONTAB_PATH}')

    def test_required_payment_and_settlement_jobs_present(self):
        text = CRONTAB_PATH.read_text(encoding='utf-8')
        self.assertIn('reconcile_checkout_payments', text)
        self.assertIn('generate_weekly_settlements', text)
        self.assertIn('--previous-week', text)
        self.assertIn('*/15', text)
        # Monday 03:00
        self.assertRegex(text, r'(?m)^0\s+3\s+\*\s+\*\s+1\s+.*generate_weekly_settlements')

    def test_job_lines_have_valid_cron_schedule_syntax(self):
        text = CRONTAB_PATH.read_text(encoding='utf-8')
        job_lines = []
        for line in text.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith('#'):
                continue
            if re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', stripped):
                continue  # SHELL=/bin/bash, PATH=...
            job_lines.append(stripped)

        self.assertGreaterEqual(len(job_lines), 6, 'Expected all documented cron jobs')
        for line in job_lines:
            self.assertRegex(
                line,
                _CRON_SCHEDULE,
                f'Invalid cron schedule syntax: {line!r}',
            )
            self.assertIn('manage.py', line)
            self.assertIn('>>', line)
