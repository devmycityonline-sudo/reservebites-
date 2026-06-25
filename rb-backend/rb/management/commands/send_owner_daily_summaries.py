from django.core.management.base import BaseCommand

from rb.models import Restaurant
from rb.owner_notifications import send_owner_daily_summary_email


class Command(BaseCommand):
    help = 'Send daily summary emails to restaurant owners who opted in.'

    def handle(self, *args, **options):
        sent = 0
        skipped = 0
        restaurants = Restaurant.objects.filter(
            is_active=True,
            approval_status='approved',
        ).select_related('owner')
        for restaurant in restaurants:
            if send_owner_daily_summary_email(restaurant):
                sent += 1
                self.stdout.write(f'Sent daily summary to {restaurant.name}')
            else:
                skipped += 1
        self.stdout.write(self.style.SUCCESS(f'Done. sent={sent} skipped={skipped}'))
