"""India Post pincode → city/state lookup for branch address cross-validation.

Uses the same public API as the frontend (api.postalpincode.in). Lookup failures
fail open: format-only checks still apply; geo mismatch is only enforced when
the lookup succeeds.
"""

from __future__ import annotations

import logging
import re
from typing import Any

import requests

logger = logging.getLogger(__name__)

PINCODE_RE = re.compile(r'^\d{6}$')
POSTAL_PINCODE_URL = 'https://api.postalpincode.in/pincode/{pincode}'
LOOKUP_TIMEOUT_SECONDS = 4.0

INDIAN_STATES = (
    'Andhra Pradesh',
    'Arunachal Pradesh',
    'Assam',
    'Bihar',
    'Chhattisgarh',
    'Goa',
    'Gujarat',
    'Haryana',
    'Himachal Pradesh',
    'Jharkhand',
    'Karnataka',
    'Kerala',
    'Madhya Pradesh',
    'Maharashtra',
    'Manipur',
    'Meghalaya',
    'Mizoram',
    'Nagaland',
    'Odisha',
    'Punjab',
    'Rajasthan',
    'Sikkim',
    'Tamil Nadu',
    'Telangana',
    'Tripura',
    'Uttar Pradesh',
    'Uttarakhand',
    'West Bengal',
    'Andaman and Nicobar Islands',
    'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi',
    'Jammu and Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry',
)

STATE_ALIASES = {
    'nct of delhi': 'Delhi',
    'delhi': 'Delhi',
    'orissa': 'Odisha',
    'pondicherry': 'Puducherry',
    'puducherry': 'Puducherry',
    'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
    'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
    'jammu & kashmir': 'Jammu and Kashmir',
    'andaman & nicobar islands': 'Andaman and Nicobar Islands',
}


def _normalize_key(value: str) -> str:
    return re.sub(r'\s+', ' ', (value or '').strip().lower().replace('&', 'and'))


def canonicalize_indian_state(raw: str) -> str | None:
    key = _normalize_key(raw)
    if not key:
        return None
    if key in STATE_ALIASES:
        return STATE_ALIASES[key]
    for name in INDIAN_STATES:
        if _normalize_key(name) == key:
            return name
    for name in INDIAN_STATES:
        nk = _normalize_key(name)
        if nk in key or key in nk:
            return name
    return None


def states_match(a: str, b: str) -> bool:
    ca = canonicalize_indian_state(a)
    cb = canonicalize_indian_state(b)
    if ca and cb:
        return ca == cb
    return _normalize_key(a) == _normalize_key(b)


def lookup_india_pincode(pincode: str, *, timeout: float = LOOKUP_TIMEOUT_SECONDS) -> dict[str, str] | None:
    """
    Return {'city', 'state'} for a valid Indian pincode, or None if unavailable/not found.

    Never raises for network/API issues — callers treat None as fail-open.
    """
    exists = india_pincode_exists(pincode, timeout=timeout)
    if exists is not True:
        return None
    pin = (pincode or '').strip()
    try:
        response = requests.get(
            POSTAL_PINCODE_URL.format(pincode=pin),
            timeout=timeout,
        )
        if response.status_code != 200:
            return None
        payload = response.json()
        if not isinstance(payload, list) or not payload:
            return None
        entry = payload[0]
        if not isinstance(entry, dict) or entry.get('Status') != 'Success':
            return None
        offices = entry.get('PostOffice') or []
        if not isinstance(offices, list) or not offices:
            return None
        post = next((row for row in offices if isinstance(row, dict) and row.get('State')), None)
        if post is None:
            return None
        state = str(post.get('State') or '').strip()
        city = str(post.get('District') or post.get('Name') or '').strip()
        if not state:
            return None
        return {'city': city, 'state': state, 'pincode': pin}
    except Exception as exc:  # noqa: BLE001 — fail open on any lookup failure
        logger.info('India pincode lookup unavailable for %s: %s', pin, exc)
        return None


def india_pincode_exists(pincode: str, *, timeout: float = LOOKUP_TIMEOUT_SECONDS) -> bool | None:
    """
    True when India Post recognizes the pincode, False when explicitly not found,
    None when lookup is unavailable (network/API error — fail open).
    """
    pin = (pincode or '').strip()
    if not PINCODE_RE.match(pin):
        return False
    try:
        response = requests.get(
            POSTAL_PINCODE_URL.format(pincode=pin),
            timeout=timeout,
        )
        if response.status_code != 200:
            return None
        payload = response.json()
        if not isinstance(payload, list) or not payload:
            return None
        entry = payload[0]
        if not isinstance(entry, dict):
            return None
        status = entry.get('Status')
        if status == 'Success':
            return True
        if status == 'Error':
            return False
        return None
    except Exception as exc:  # noqa: BLE001
        logger.info('India pincode existence check unavailable for %s: %s', pin, exc)
        return None


def validate_branch_address_geo(
    *,
    city: str,
    state: str,
    pincode: str,
    require_complete_when_pin: bool = True,
) -> dict[str, str]:
    """
    Validate branch postal fields.

    Returns a dict of field → error message (empty if OK / fail-open).
    When the postal API cannot be reached, only format checks apply.
    Geo cross-check runs only when a pincode is present.
    """
    errors: dict[str, str] = {}
    city_s = (city or '').strip()
    state_s = (state or '').strip()
    pin_s = (pincode or '').strip()

    if pin_s and not PINCODE_RE.match(pin_s):
        errors['pincode'] = 'Pincode must be exactly 6 digits.'
        return errors

    if not pin_s:
        return errors

    if require_complete_when_pin:
        if not city_s:
            errors['city'] = 'City is required when pincode is set.'
        if not state_s:
            errors['state'] = 'State is required when pincode is set.'

    if errors or not state_s:
        return errors

    looked_up = lookup_india_pincode(pin_s)
    if looked_up is None:
        # Fail open — format-only validation already applied.
        return errors

    pin_state = looked_up['state']
    if not states_match(pin_state, state_s):
        display = canonicalize_indian_state(pin_state) or pin_state
        selected = canonicalize_indian_state(state_s) or state_s
        errors['pincode'] = (
            f'This pincode belongs to {display}, not {selected} — '
            f'please check City/State/Pincode'
        )
    return errors


def assert_branch_address_geo_or_raise(attrs: dict[str, Any], instance=None) -> None:
    """Raise serializers.ValidationError-compatible dict from attrs + optional instance."""
    from rest_framework import serializers

    address_keys = ('city', 'state', 'pincode')
    touching_address = any(key in attrs for key in address_keys)
    # Partial updates that don't touch postal fields skip geo checks (don't block hours/coords edits).
    if instance is not None and not touching_address:
        return

    city = attrs.get('city')
    state = attrs.get('state')
    pincode = attrs.get('pincode')
    if city is None and instance is not None:
        city = instance.city
    if state is None and instance is not None:
        state = instance.state
    if pincode is None and instance is not None:
        pincode = instance.pincode

    errors = validate_branch_address_geo(
        city=city or '',
        state=state or '',
        pincode=pincode or '',
    )
    if errors:
        raise serializers.ValidationError(errors)
