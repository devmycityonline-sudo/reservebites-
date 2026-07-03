from django.core.management.base import BaseCommand

from rb.loyalty_config_services import get_loyalty_expiry_config
from rb.loyalty_services import warn_expiring_loyalty_points


class Command(BaseCommand):
    help = 'Notify customers before their loyalty points expire (uses expiry_warning_days config).'

    def handle(self, *args, **options):
        config = get_loyalty_expiry_config()
        warned = warn_expiring_loyalty_points()
        self.stdout.write(
            self.style.SUCCESS(
                f'Sent {warned} expiry warning notifications (window: {config.expiry_warning_days} days)'
            )
        )
