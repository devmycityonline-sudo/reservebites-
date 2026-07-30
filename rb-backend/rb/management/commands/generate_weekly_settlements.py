"""Generate weekly restaurant settlements (Monday–Sunday weeks)."""

from __future__ import annotations

import logging
from datetime import date, timedelta

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from rb.settlement_models import RestaurantSettlement, week_bounds_for
from rb.services.settlement_service import generate_weekly_settlements_for_all

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = (
        'Generate weekly settlements for all active restaurants '
        '(Monday–Sunday). Idempotent per restaurant/branch/week.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--week-start',
            type=str,
            default='',
            help='ISO Monday date of the week to generate (e.g. 2026-07-20).',
        )
        parser.add_argument(
            '--previous-week',
            action='store_true',
            help=(
                'Generate the last completed Mon–Sun week '
                '(use for Monday cron after the week ends).'
            ),
        )

    def handle(self, *args, **options):
        week_start = self._resolve_week_start(options)
        if week_start is not None:
            week_end = week_start + timedelta(days=6)
        else:
            week_start, week_end = week_bounds_for(timezone.localdate())

        before_count = RestaurantSettlement.objects.filter(
            week_start=week_start,
            week_end=week_end,
        ).count()

        self.stdout.write(
            f'Generating settlements for week {week_start.isoformat()} … {week_end.isoformat()}'
        )
        logger.info(
            'generate_weekly_settlements start week_start=%s week_end=%s existing=%s',
            week_start,
            week_end,
            before_count,
        )

        try:
            settlements = generate_weekly_settlements_for_all(week_start=week_start)
        except Exception:
            logger.exception(
                'generate_weekly_settlements FAILED week_start=%s week_end=%s',
                week_start,
                week_end,
            )
            raise

        after_count = RestaurantSettlement.objects.filter(
            week_start=week_start,
            week_end=week_end,
        ).count()
        created = max(0, after_count - before_count)
        refreshed = len(settlements) - created

        summary = (
            f'week={week_start}..{week_end} '
            f'processed={len(settlements)} created={created} '
            f'refreshed_or_unchanged={refreshed} total_for_week={after_count}'
        )
        logger.info('generate_weekly_settlements success %s', summary)
        self.stdout.write(self.style.SUCCESS(f'Weekly settlements complete: {summary}'))
        for settlement in settlements:
            self.stdout.write(
                f'  restaurant={settlement.restaurant_id} branch={settlement.branch_id} '
                f'status={settlement.status} orders={settlement.order_count} '
                f'net={settlement.net_payout}'
            )

    def _resolve_week_start(self, options) -> date | None:
        previous = bool(options.get('previous_week'))
        raw = (options.get('week_start') or '').strip()
        if previous and raw:
            raise CommandError('Use either --previous-week or --week-start, not both.')
        if previous:
            current_start, _ = week_bounds_for(timezone.localdate())
            return current_start - timedelta(days=7)
        if not raw:
            return None
        try:
            parsed = date.fromisoformat(raw)
        except ValueError as exc:
            raise CommandError(f'Invalid --week-start ISO date: {raw!r}') from exc
        expected_start, _ = week_bounds_for(parsed)
        if parsed != expected_start:
            raise CommandError(
                f'--week-start must be a Monday (got {parsed.isoformat()}, '
                f'expected {expected_start.isoformat()} for that week).'
            )
        return parsed
