from django.core.management.base import BaseCommand
from django.core.exceptions import ValidationError

from rb.models import User


class Command(BaseCommand):
    help = 'Create a super admin account (password optional — use email + OTP to sign in)'

    def add_arguments(self, parser):
        parser.add_argument('--username', required=True, type=str)
        parser.add_argument('--email', required=True, type=str, help='Admin login email for OTP')
        parser.add_argument('--name', required=True, type=str)
        parser.add_argument(
            '--password',
            required=False,
            type=str,
            default='',
            help='Optional. Omit for OTP-only admin login.',
        )

    def handle(self, *args, **options):
        username = options['username'].strip()
        email = options['email'].strip().lower()
        name = options['name'].strip()
        password = (options['password'] or '').strip()

        existing = User.objects.filter(username=username).first()
        if existing:
            existing.email = email
            existing.full_name = name
            existing.role = User.Role.SUPER_ADMIN
            existing.is_staff = True
            existing.is_superuser = True
            existing.is_active = True
            existing.auth_provider = User.AuthProvider.EMAIL_OTP
            if password:
                existing.set_password(password)
            else:
                existing.set_unusable_password()
            try:
                existing.save()
            except ValidationError as exc:
                self.stdout.write(self.style.ERROR(str(exc)))
                return
            self.stdout.write(self.style.SUCCESS(f'Updated admin {existing.username} ({email}).'))
            return

        if User.objects.filter(email__iexact=email).exclude(username=username).exists():
            self.stdout.write(self.style.ERROR(f'Email {email} is already used by another account.'))
            return

        if password:
            try:
                user = User.objects.create_superuser(
                    username=username,
                    password=password,
                    full_name=name,
                    email=email,
                )
                user.auth_provider = User.AuthProvider.EMAIL_OTP
                user.save(update_fields=['auth_provider'])
            except ValidationError as exc:
                self.stdout.write(self.style.ERROR(str(exc)))
                return
        else:
            try:
                user = User.objects.create_user(
                    username=username,
                    password=None,
                    full_name=name,
                    email=email,
                    role=User.Role.SUPER_ADMIN,
                    is_staff=True,
                    is_superuser=True,
                    is_active=True,
                    auth_provider=User.AuthProvider.EMAIL_OTP,
                )
            except ValidationError as exc:
                self.stdout.write(self.style.ERROR(str(exc)))
                return

        self.stdout.write(
            self.style.SUCCESS(
                f'Admin "{user.username}" created. Sign in at /admin/login with {email} + OTP.',
            ),
        )
