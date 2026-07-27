from django.core.management.base import BaseCommand

from rb.walkin_services import expire_stale_walkin_entries


class Command(BaseCommand):
    help = (
        'Overnight cleanup: cancel waiting walk-in guests and mark called guests '
        'as no-show when they joined on a previous Asia/Kolkata calendar day.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Count matching entries without updating them.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        count = expire_stale_walkin_entries(dry_run=dry_run)
        if dry_run:
            self.stdout.write(
                self.style.WARNING(f'Would expire {count} stale walk-in queue entr{"y" if count == 1 else "ies"}.')
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(f'Expired {count} stale walk-in queue entr{"y" if count == 1 else "ies"}.')
            )
