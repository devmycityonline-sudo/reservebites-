"""Offer promo-code generation and uniqueness helpers."""

from __future__ import annotations

import secrets
import string

from rb.offer_models import Offer

_CODE_ALPHABET = string.ascii_uppercase + string.digits
_DEFAULT_PREFIX = 'OFFER'
_DEFAULT_SUFFIX_LENGTH = 6
_MAX_GENERATION_ATTEMPTS = 5


def offer_code_taken(code: str, *, exclude_offer_id: int | None = None) -> bool:
    cleaned = (code or '').strip()
    if not cleaned:
        return False
    qs = Offer.objects.filter(code__iexact=cleaned)
    if exclude_offer_id:
        qs = qs.exclude(pk=exclude_offer_id)
    return qs.exists()


def generate_unique_offer_code(
    prefix: str = _DEFAULT_PREFIX,
    *,
    suffix_length: int = _DEFAULT_SUFFIX_LENGTH,
    max_attempts: int = _MAX_GENERATION_ATTEMPTS,
) -> str:
    """
    Generate a platform-unique offer code (OFFER + random suffix).

  Suffix uses 36 alphanumeric chars; at length 6 that is 36^6 (~2.2B) possibilities,
  so accidental collision is negligible. We still check the DB and retry on conflict.
    """
    normalized_prefix = (prefix or _DEFAULT_PREFIX).strip().upper()
    if not normalized_prefix:
        raise ValueError('Offer code prefix is required.')

    for _ in range(max_attempts):
        suffix = ''.join(secrets.choice(_CODE_ALPHABET) for _ in range(suffix_length))
        code = f'{normalized_prefix}{suffix}'
        if not offer_code_taken(code):
            return code

    raise ValueError('Unable to generate a unique offer code. Please try again.')
