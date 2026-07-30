"""RAZORPAY_WEBHOOK_SECRET production checks (fail-closed webhook verification)."""

from __future__ import annotations

import logging
import os

from django.conf import settings
from django.core.checks import Warning, register

logger = logging.getLogger(__name__)

MISSING_WEBHOOK_SECRET_IN_PROD_MSG = (
    'CRITICAL: Razorpay API keys are set but RAZORPAY_WEBHOOK_SECRET is blank. '
    'Webhook endpoints reject all events while the secret is unset (fail-closed). '
    'Set the secret from Razorpay Dashboard → Webhooks so payment/SaaS events can be verified.'
)


def razorpay_keys_configured() -> bool:
    return bool(
        (os.getenv('RAZORPAY_KEY_ID') or '').strip()
        and (os.getenv('RAZORPAY_KEY_SECRET') or '').strip()
    )


def webhook_secret_configured() -> bool:
    return bool((os.getenv('RAZORPAY_WEBHOOK_SECRET') or '').strip())


def production_missing_webhook_secret() -> bool:
    """True when prod has Razorpay keys but no webhook secret (webhooks will all fail)."""
    if getattr(settings, 'DEBUG', True):
        return False
    if not razorpay_keys_configured():
        return False
    return not webhook_secret_configured()


def warn_if_production_missing_webhook_secret() -> None:
    if not production_missing_webhook_secret():
        return
    logger.critical(MISSING_WEBHOOK_SECRET_IN_PROD_MSG)


@register()
def check_production_razorpay_webhook_secret(app_configs, **kwargs):
    """Django system check (rb.W003): WARN when prod has keys but no webhook secret."""
    if not production_missing_webhook_secret():
        return []
    return [
        Warning(
            MISSING_WEBHOOK_SECRET_IN_PROD_MSG,
            id='rb.W003',
            hint=(
                'Copy the signing secret from Razorpay Dashboard → Webhooks into '
                'RAZORPAY_WEBHOOK_SECRET (see rb-backend/.env.example).'
            ),
        ),
    ]
