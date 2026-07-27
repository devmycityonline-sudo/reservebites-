"""Shared validation helpers for customer delivery addresses."""

from __future__ import annotations

import re

PINCODE_RE = re.compile(r'^\d{6}$')


def _has_alnum(value: str) -> bool:
    return any(ch.isalnum() for ch in value)


def _has_letter(value: str) -> bool:
    return any(ch.isalpha() for ch in value)


def clean_optional_text(value, *, max_length: int, field_label: str) -> str:
    text = (value or '').strip()
    if not text:
        return ''
    if len(text) > max_length:
        raise ValueError(f'{field_label} cannot exceed {max_length} characters.')
    if not _has_alnum(text):
        raise ValueError(f'Enter a valid {field_label.lower()} (not symbols only).')
    return text


def clean_required_text(
    value,
    *,
    field_label: str,
    min_length: int,
    max_length: int,
    require_letter: bool = False,
) -> str:
    text = (value or '').strip()
    if not text:
        raise ValueError(f'{field_label} is required.')
    if len(text) < min_length:
        raise ValueError(f'{field_label} must be at least {min_length} characters.')
    if len(text) > max_length:
        raise ValueError(f'{field_label} cannot exceed {max_length} characters.')
    if require_letter:
        if not _has_letter(text):
            raise ValueError(
                f'Enter a valid {field_label.lower()} (letters required, not numbers/symbols only).'
            )
    elif not _has_alnum(text):
        raise ValueError(f'Enter a valid {field_label.lower()} (not symbols only).')
    return text


def clean_pincode(value) -> str:
    pin = (value or '').strip()
    if not pin:
        raise ValueError('Pincode is required.')
    if not PINCODE_RE.match(pin):
        raise ValueError('Pincode must be exactly 6 digits.')
    return pin
