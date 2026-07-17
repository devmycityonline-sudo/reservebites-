"""
Trial reminder notifications near the end of each restaurant's trial.

Uses days-remaining (not a hardcoded day-of-trial calendar) so reminders stay
correct when SaaSBillingConfig.trial_period_days changes.

Crontab (with run_daily_billing):

  20 1 * * * cd /opt/reservebites/rb-backend && /opt/reservebites/venv/bin/python manage.py send_trial_reminders >> /var/log/reservebites/trial_reminders.log 2>&1
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from rb.models import Notification
from rb.saas_billing_models import RestaurantSubscription


class Command(BaseCommand):
    help = 'Send trial reminders when ~4 days, ~2 days, and 0 days remain.'

    def handle(self, *args, **options):
        now = timezone.now()
        sent = 0
        trials = RestaurantSubscription.objects.filter(
            status=RestaurantSubscription.Status.TRIAL,
            trial_ends_at__isnull=False,
        ).select_related('restaurant', 'restaurant__owner')

        for sub in trials:
            remaining = (sub.trial_ends_at.date() - now.date()).days
            owner = sub.restaurant.owner
            if owner is None:
                continue

            # ~4 / ~2 / 0 days remaining (flags keep original day_10/12/14 names)
            if remaining <= 4 and not sub.trial_reminder_day_10_sent:
                days_copy = max(remaining, 0)
                self._notify(
                    owner,
                    'Trial: a few days left',
                    f'{sub.restaurant.name}: your ReserveBites trial ends in about {days_copy} day(s). Pick a plan to stay active.',
                )
                sub.trial_reminder_day_10_sent = True
                sub.save(update_fields=['trial_reminder_day_10_sent', 'updated_at'])
                sent += 1

            if remaining <= 2 and not sub.trial_reminder_day_12_sent:
                self._notify(
                    owner,
                    'Trial: almost over',
                    f'{sub.restaurant.name}: only ~{max(remaining, 0)} day(s) left on your trial. Activate a plan to avoid limited access.',
                )
                sub.trial_reminder_day_12_sent = True
                sub.save(update_fields=['trial_reminder_day_12_sent', 'updated_at'])
                sent += 1

            if remaining <= 0 and not sub.trial_reminder_day_14_sent:
                self._notify(
                    owner,
                    'Trial ending today',
                    f'{sub.restaurant.name}: trial ends today. Activate billing to keep full access.',
                )
                sub.trial_reminder_day_14_sent = True
                sub.save(update_fields=['trial_reminder_day_14_sent', 'updated_at'])
                sent += 1

        self.stdout.write(self.style.SUCCESS(f'Done. reminders_sent={sent}'))

    def _notify(self, user, title, message):
        Notification.objects.create(
            user=user,
            type=Notification.NotificationType.SAAS_TRIAL_REMINDER,
            title=title,
            message=message,
            redirect_url='/restaurant-panel/billing/plans',
        )
