from django.core.management.base import BaseCommand
from django.db.models import Q

from rb.models import CustomerAddress, Notification, User
from rb.order_models import Order
from rb.platform_models import SupportTicket

DEFAULT_TEST_PREFIX = 'flowcheck_test_'


class Command(BaseCommand):
    help = (
        'Delete test accounts and owned artifacts using a standardized prefix. '
        f'Default prefix: {DEFAULT_TEST_PREFIX}'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--prefix',
            default=DEFAULT_TEST_PREFIX,
            type=str,
            help='Prefix used for test accounts (username/email/full_name).',
        )

    def handle(self, *args, **options):
        prefix = (options.get('prefix') or DEFAULT_TEST_PREFIX).strip().lower()
        users_qs = User.objects.filter(
            Q(username__istartswith=prefix)
            | Q(email__istartswith=prefix)
            | Q(full_name__istartswith=prefix)
        ).order_by('id')

        user_count = users_qs.count()
        if user_count == 0:
            self.stdout.write(
                self.style.SUCCESS(f"Nothing to clean up for prefix '{prefix}'.")
            )
            return

        user_ids = list(users_qs.values_list('id', flat=True))
        summary = {
            'users': user_count,
            'support_tickets': SupportTicket.objects.filter(user_id__in=user_ids).count(),
            'orders': Order.objects.filter(user_id__in=user_ids).count(),
            'addresses': CustomerAddress.objects.filter(user_id__in=user_ids).count(),
            'notifications': Notification.objects.filter(user_id__in=user_ids).count(),
        }
        usernames = list(users_qs.values_list('username', flat=True))

        users_qs.delete()

        self.stdout.write(self.style.WARNING(f"Deleted test artifacts for prefix '{prefix}'"))
        self.stdout.write(f"Users deleted: {summary['users']}")
        self.stdout.write(f"Support tickets deleted: {summary['support_tickets']}")
        self.stdout.write(f"Orders deleted: {summary['orders']}")
        self.stdout.write(f"Addresses deleted: {summary['addresses']}")
        self.stdout.write(f"Notifications deleted: {summary['notifications']}")
        self.stdout.write(f"Affected users: {', '.join(usernames)}")
