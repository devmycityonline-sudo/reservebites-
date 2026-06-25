from django.core.management.base import BaseCommand

from rb.services.settlement_service import generate_weekly_settlements_for_all


class Command(BaseCommand):
    help = 'Generate weekly settlements for all active restaurants (Monday–Sunday).'

    def handle(self, *args, **options):
        settlements = generate_weekly_settlements_for_all()
        self.stdout.write(self.style.SUCCESS(f'Generated {len(settlements)} settlement records'))
