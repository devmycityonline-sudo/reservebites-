from django.core.management.base import BaseCommand

from rb.models import Reservation
from rb.reservation_services import reservation_local_now
from rb.reservation_table_sync import sync_tables_for_reservation_status


class Command(BaseCommand):
    help = (
        'Mark floor tables RESERVED for confirmed reservations whose '
        'reservation_date is today (Asia/Kolkata). Run daily at midnight.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Count matching reservations without updating tables.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        today = reservation_local_now().date()
        qs = (
            Reservation.objects.filter(
                status=Reservation.Status.CONFIRMED,
                reservation_date=today,
                table__isnull=False,
            )
            .select_related('table')
            .order_by('id')
        )
        count = qs.count()
        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f'Would sync {count} confirmed reservation table(s) for {today}.'
                )
            )
            return

        synced = 0
        for reservation in qs:
            sync_tables_for_reservation_status(reservation, Reservation.Status.CONFIRMED)
            synced += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'Synced {synced} confirmed reservation table(s) for {today}.'
            )
        )
