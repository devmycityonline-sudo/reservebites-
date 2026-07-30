"""Reconcile stuck checkout payment sessions via Razorpay status sync + fulfill."""

from __future__ import annotations

import logging

from django.core.management.base import BaseCommand

from rb.checkout_reconciliation import reconcile_stale_checkout_sessions
from rb.kiosk_razorpay import razorpay_configured

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = (
        'Sync Razorpay and fulfill checkout sessions stuck PENDING (or PAID without an order). '
        'Intended for cron every 15 minutes.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--min-age-seconds',
            type=int,
            default=120,
            help=(
                'Only reconcile sessions at least this old (default 120). '
                'Keeps browser verify ahead of the cron sweep.'
            ),
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=50,
            help='Maximum sessions to process per run (default 50).',
        )

    def handle(self, *args, **options):
        if not razorpay_configured():
            msg = (
                'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set — '
                'reconcile_checkout_payments requires Razorpay integration to do real work. Skipping.'
            )
            logger.warning(msg)
            self.stderr.write(self.style.WARNING(msg))
            return

        reconciled = reconcile_stale_checkout_sessions(
            limit=options['limit'],
            min_age_seconds=options['min_age_seconds'],
        )
        if not reconciled:
            self.stdout.write(self.style.SUCCESS('No stuck checkout sessions found.'))
            return
        for session in reconciled:
            order_number = session.order.order_number if session.order_id else '—'
            line = (
                f'Reconciled session {session.id} -> order {order_number} ({session.reference})'
            )
            logger.info(line)
            self.stdout.write(line)
        self.stdout.write(self.style.SUCCESS(f'Reconciled {len(reconciled)} session(s).'))
