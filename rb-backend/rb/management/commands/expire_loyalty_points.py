from django.core.management.base import BaseCommand

from rb.loyalty_config_services import get_loyalty_expiry_config
from rb.loyalty_services import expire_loyalty_points


class Command(BaseCommand):
    help = 'Expire loyalty points past the configured duration (FIFO lots).'

    def handle(self, *args, **options):
        config = get_loyalty_expiry_config()
        expired = expire_loyalty_points()
        self.stdout.write(
            self.style.SUCCESS(
                f'Expired {expired} loyalty points (policy: {config.expiry_duration} {config.expiry_unit})'
            )
        )
