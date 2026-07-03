from django.core.management.base import BaseCommand

from rb.loyalty_services import award_birthday_bonuses


class Command(BaseCommand):
    help = 'Credit birthday loyalty bonuses for customers whose birthday is today.'

    def handle(self, *args, **options):
        awarded = award_birthday_bonuses()
        self.stdout.write(self.style.SUCCESS(f'Awarded birthday bonuses to {awarded} customers'))
