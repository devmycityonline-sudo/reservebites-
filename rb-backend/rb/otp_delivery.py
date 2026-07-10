"""OTP generation and delivery.

In dev (`DEBUG=True`) we keep OTP deterministic, but we still attempt SMTP.
If SMTP fails in dev (e.g. Gmail daily limits), we allow login to continue
by not raising—OTP verification will still work with the fixed code.
"""

import logging
import os
import random
import string

from django.conf import settings

from rb.email_service import send_branded_email

logger = logging.getLogger(__name__)

DEFAULT_DEV_OTP = '123456'


def _dev_otp_enabled() -> bool:
    """Fixed dev OTP is allowed only when Django DEBUG is explicitly on."""
    return settings.DEBUG is True


def generate_otp_code() -> str:
    """In DEBUG, use a fixed dev OTP (override via DEV_OTP_CODE). Production uses random."""
    if not _dev_otp_enabled():
        return ''.join(random.choices(string.digits, k=6))

    code = os.getenv('DEV_OTP_CODE', DEFAULT_DEV_OTP).strip()
    if len(code) == 6 and code.isdigit():
        return code
    return DEFAULT_DEV_OTP


def deliver_otp_email(
    *,
    email: str,
    otp_code: str,
    subject: str,
    recipient_name: str,
) -> None:
    """Send OTP email.

    Dev behavior:
    - Attempt to send via SMTP (so behavior stays realistic).
    - If sending fails, don't break auth flows; OTP is fixed in dev.
    """
    try:
        send_branded_email(
            subject=subject,
            template_name='otp',
            context={
                'otp_code': otp_code,
                'expiry_minutes': 10,
                'recipient_name': recipient_name,
            },
            recipient_list=[email],
        )
    except Exception as exc:
        if _dev_otp_enabled():
            logger.warning(
                'DEV OTP email failed for %s; continuing. OTP=%s Error=%s',
                email,
                otp_code,
                exc,
            )
            return
        raise
