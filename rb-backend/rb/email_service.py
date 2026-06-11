from django.conf import settings
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils import timezone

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
    plain_message, html_message = render_branded_email(template_name, context)
    sender = from_email or settings.EMAIL_HOST_USER or settings.DEFAULT_FROM_EMAIL
    send_mail(
        subject=subject,
        message=plain_message,
        from_email=sender,
        recipient_list=recipient_list,
        html_message=html_message,
        fail_silently=False,
    )
