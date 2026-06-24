import os
from pathlib import Path

from django.conf import settings
from dotenv import load_dotenv


def refresh_email_settings_from_env():
    """Re-read .env so email credentials stay current without restarting runserver."""
    env_path = Path(settings.BASE_DIR) / '.env'
    if env_path.exists():
        load_dotenv(env_path, override=True)

    email_host_user = os.getenv('EMAIL_HOST_USER', '').strip()
    email_host_password = os.getenv('EMAIL_HOST_PASSWORD', '').replace(' ', '')

    settings.EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com')
    settings.EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
    settings.EMAIL_HOST_USER = email_host_user
    settings.EMAIL_HOST_PASSWORD = email_host_password
    settings.EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True') == 'True'
    settings.DEFAULT_FROM_EMAIL = (
        os.getenv('DEFAULT_FROM_EMAIL') or email_host_user or 'noreply@reservebites.com'
    )

    if os.getenv('EMAIL_BACKEND'):
        settings.EMAIL_BACKEND = os.getenv('EMAIL_BACKEND')
    elif email_host_user and email_host_password:
        settings.EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
    else:
        settings.EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
