import uuid
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from rb.models import Restaurant


class Command(BaseCommand):
    help = (
        'Backfill legacy application view tokens added before expiry/single-use fields. '
        'Default behavior revokes legacy tokens immediately.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show affected rows without applying updates.',
        )
        parser.add_argument(
            '--grace-minutes',
            type=int,
            default=None,
            help='If set (>0), keep token usable for this many minutes instead of revoking immediately.',
        )

    def handle(self, *args, **options):
        dry_run = bool(options.get('dry_run'))
        grace_minutes = options.get('grace_minutes')

        if grace_minutes is not None and grace_minutes <= 0:
            self.stderr.write(self.style.ERROR('--grace-minutes must be greater than 0.'))
            return

        now = timezone.now()
        legacy_qs = Restaurant.objects.filter(
            application_view_token__isnull=False,
            application_view_token_expires_at__isnull=True,
        ).order_by('id')

        restaurant_ids = list(legacy_qs.values_list('id', flat=True))
        total = len(restaurant_ids)

        self.stdout.write(f'Legacy token rows detected: {total}')
        if restaurant_ids:
            self.stdout.write(f'Affected restaurant IDs: {", ".join(str(pk) for pk in restaurant_ids)}')

        if total == 0:
            self.stdout.write(self.style.SUCCESS('No legacy application view tokens to backfill.'))
            return

        if dry_run:
            mode = 'grace window' if grace_minutes is not None else 'revoke'
            self.stdout.write(self.style.WARNING(f'DRY RUN only. Planned mode: {mode}.'))
            return

        with transaction.atomic():
            if grace_minutes is not None:
                expires_at = now + timedelta(minutes=grace_minutes)
                updated = legacy_qs.update(
                    application_view_token_expires_at=expires_at,
                    application_view_token_used_at=None,
                )
                self.stdout.write(
                    self.style.SUCCESS(
                        f'Backfilled {updated} legacy tokens with grace expiry at {expires_at.isoformat()}.'
                    )
                )
            else:
                # "Revoke" mode (default): rotate to a new random token and mark it immediately unusable.
                # We cannot null out application_view_token because the model field is non-null.
                updated = 0
                for restaurant in legacy_qs.iterator(chunk_size=200):
                    restaurant.application_view_token = uuid.uuid4()
                    restaurant.application_view_token_expires_at = now
                    restaurant.application_view_token_used_at = now
                    restaurant.save(
                        update_fields=[
                            'application_view_token',
                            'application_view_token_expires_at',
                            'application_view_token_used_at',
                        ]
                    )
                    updated += 1
                self.stdout.write(
                    self.style.SUCCESS(
                        f'Revoked {updated} legacy tokens by rotating and immediately expiring them.'
                    )
                )

        self.stdout.write(self.style.SUCCESS('Backfill complete.'))
