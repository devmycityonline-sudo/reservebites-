from django.core.management.base import BaseCommand

from rb.walkin_services import expire_stale_walkin_entries


class Command(BaseCommand):
    help = 'Expire stale walk-in queue entries that have passed their time window'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Count matching entries without updating them.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        expired_count = expire_stale_walkin_entries(dry_run=dry_run)
        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f'Would expire {expired_count} stale walk-in entr'
                    f'{"y" if expired_count == 1 else "ies"}'
                )
            )
            return
        self.stdout.write(
            self.style.SUCCESS(
                f'Expired {expired_count} stale walk-in entries'
            )
        )
