from django.core.management.base import BaseCommand

from rb.checkout_reconciliation import reconcile_stale_checkout_sessions


class Command(BaseCommand):
    help = 'Sync Razorpay and fulfill checkout sessions stuck without an order.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--min-age-seconds',
            type=int,
            default=120,
            help='Only reconcile sessions at least this old (default 120).',
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=50,
            help='Maximum sessions to process per run (default 50).',
        )

    def handle(self, *args, **options):
        reconciled = reconcile_stale_checkout_sessions(
            limit=options['limit'],
            min_age_seconds=options['min_age_seconds'],
        )
        if not reconciled:
            self.stdout.write(self.style.SUCCESS('No stuck checkout sessions found.'))
            return
        for session in reconciled:
            order_number = session.order.order_number if session.order_id else '—'
            self.stdout.write(
                f'Reconciled session {session.id} -> order {order_number} ({session.reference})'
            )
        self.stdout.write(self.style.SUCCESS(f'Reconciled {len(reconciled)} session(s).'))
