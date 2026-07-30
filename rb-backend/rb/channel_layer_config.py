"""Production channel-layer / Redis configuration checks."""

from __future__ import annotations

import os

from django.conf import settings
from django.core.checks import Warning, register

MISSING_REDIS_IN_PROD_MSG = (
    'CRITICAL: Running in production mode (DEBUG=False) without REDIS_URL configured. '
    'Real-time order updates will NOT work correctly across multiple devices/sessions — '
    'the channel layer will silently fall back to in-memory, which only works within a '
    'single process. Set REDIS_URL before deploying. See docs/REDIS.md.'
)


def production_missing_redis_url() -> bool:
    """True when the silent InMemory fallback will break cross-device realtime."""
    if getattr(settings, 'DEBUG', True):
        return False
    redis_url = (os.getenv('REDIS_URL') or '').strip()
    return not redis_url


@register()
def check_production_redis_for_channels(app_configs, **kwargs):
    """
    Django system check (rb.W002): WARN when DEBUG=False and REDIS_URL is blank.

    Sole Redis-missing signal for operators — settings.py intentionally does not
    emit a RuntimeWarning (that duplicated this check and noisy local DEBUG runs).
    """
    if not production_missing_redis_url():
        return []
    return [
        Warning(
            MISSING_REDIS_IN_PROD_MSG,
            id='rb.W002',
            hint='Set REDIS_URL before deploying so Channels uses RedisChannelLayer.',
        ),
    ]
