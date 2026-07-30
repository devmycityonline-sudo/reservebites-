"""Deprecated alias — prefer `expire_stale_walkin_entries` (same behaviour)."""

from django.core.management import call_command
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = (
        'Deprecated alias for expire_stale_walkin_entries. '
        'Schedule expire_stale_walkin_entries via cron instead.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Count matching entries without updating them.',
        )

    def handle(self, *args, **options):
        call_command(
            'expire_stale_walkin_entries',
            dry_run=options['dry_run'],
            stdout=self.stdout,
            stderr=self.stderr,
        )
