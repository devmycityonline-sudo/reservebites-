from django.core.management.base import BaseCommand

from rb.models import User


class Command(BaseCommand):
    help = 'Create a superuser admin account'

    def add_arguments(self, parser):
        parser.add_argument('--username', required=True, type=str)
        parser.add_argument('--password', required=True, type=str)
        parser.add_argument('--name', required=True, type=str)
        parser.add_argument('--email', required=False, type=str, default='')

    def handle(self, *args, **options):
        username = options['username']
        password = options['password']
        name = options['name']
        email = options['email'] or None

        if User.objects.filter(username=username).exists():
            self.stdout.write(self.style.WARNING(f'User {username} already exists, skipping.'))
            return

        user = User.objects.create_superuser(
            username=username,
            password=password,
            full_name=name,
            email=email,
        )

        self.stdout.write(self.style.SUCCESS(f'Superuser {user.username} created successfully.'))
