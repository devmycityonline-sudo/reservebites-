from django.core.management.base import BaseCommand

from rb.live_order_services import DEFAULT_EXPIRE_AFTER_HOURS, expire_stale_pending_orders


class Command(BaseCommand):
    help = (
        'Auto-reject pending live-channel orders (delivery/takeaway/drive-through/dine-in) '
        'that have sat unaccepted in New longer than the threshold (default 24h).'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--hours',
            type=int,
            default=DEFAULT_EXPIRE_AFTER_HOURS,
            help=f'Reject pending orders older than this many hours (default {DEFAULT_EXPIRE_AFTER_HOURS}).',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Count matching orders without updating them.',
        )

    def handle(self, *args, **options):
        hours = options['hours']
        dry_run = options['dry_run']
        count = expire_stale_pending_orders(hours=hours, dry_run=dry_run)
        if dry_run:
            self.stdout.write(
                self.style.WARNING(f'Would expire {count} pending order(s) older than {hours}h.')
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(f'Expired {count} pending order(s) older than {hours}h.')
            )
