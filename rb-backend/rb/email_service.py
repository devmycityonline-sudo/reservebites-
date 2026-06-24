from django.conf import settings
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils import timezone
import logging

from rb.email_config import refresh_email_settings_from_env

logger = logging.getLogger(__name__)

BRAND_NAME = 'ReserveBites'
BRAND_TAGLINE = 'Order food, book tables, and discover the best restaurants around you.'
BRAND_COLOR = '#FF4500'
BRAND_COLOR_DARK = '#E63E00'
BRAND_WEB_URL = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080')


def brand_context(extra=None):
    ctx = {
        'brand_name': BRAND_NAME,
        'brand_tagline': BRAND_TAGLINE,
        'brand_color': BRAND_COLOR,
        'brand_color_dark': BRAND_COLOR_DARK,
        'brand_web_url': BRAND_WEB_URL,
        'support_email': settings.DEFAULT_FROM_EMAIL,
        'year': timezone.now().year,
    }
    if extra:
        ctx.update(extra)
    return ctx


def render_branded_email(template_name, context=None):
    ctx = brand_context(context)
    html_message = render_to_string(f'emails/{template_name}.html', ctx)
    plain_message = render_to_string(f'emails/{template_name}.txt', ctx)
    return plain_message, html_message


def send_branded_email(*, subject, template_name, context, recipient_list, from_email=None):
    refresh_email_settings_from_env()
    plain_message, html_message = render_branded_email(template_name, context)
    sender = from_email or settings.DEFAULT_FROM_EMAIL or settings.EMAIL_HOST_USER
    recipients = [e.strip() for e in recipient_list if e and str(e).strip()]
    if not recipients:
        logger.warning('send_branded_email skipped: empty recipient_list for %s', subject)
        return
    send_mail(
        subject=subject,
        message=plain_message,
        from_email=sender,
        recipient_list=recipients,
        html_message=html_message,
        fail_silently=False,
    )
    logger.info('Email sent: subject=%r recipients=%s', subject, recipients)


def send_reservation_confirmation_email(reservation):
    recipient = reservation.guest_email or (
        reservation.customer.email if reservation.customer else None
    )
    if not recipient:
        return

    send_branded_email(
        subject=f'Reservation Request — {reservation.reservation_number}',
        template_name='reservation_confirmation',
        context={
            'reservation': reservation,
            'recipient_name': reservation.guest_name,
        },
        recipient_list=[recipient],
    )
