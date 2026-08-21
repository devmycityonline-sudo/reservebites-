"""Ola Maps forward geocoding (same provider as the customer/owner frontend)."""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from enum import Enum
from typing import Any

import requests
from django.conf import settings

from rb.branch_coords import coords_are_plausible

logger = logging.getLogger(__name__)

OLA_PLACES_GEOCODE_URL = 'https://api.olamaps.io/places/v1/geocode'
DEFAULT_RATE_LIMIT_SECONDS = 0.35


class GeocodeConfidence(str, Enum):
    HIGH = 'high'
    MEDIUM = 'medium'
    LOW = 'low'
    FAILED = 'failed'


@dataclass(frozen=True)
class GeocodeResult:
    lat: float | None
    lng: float | None
    confidence: GeocodeConfidence
    formatted_address: str
    location_type: str
    partial_match: bool
    raw_status: str
    reason: str


def cap_geocode_confidence(result: GeocodeResult, cap: GeocodeConfidence) -> GeocodeResult:
    """Never promote above `cap`; used for city-level address pre-filter caps."""
    order = {
        GeocodeConfidence.HIGH: 3,
        GeocodeConfidence.MEDIUM: 2,
        GeocodeConfidence.LOW: 1,
        GeocodeConfidence.FAILED: 0,
    }
    if order[result.confidence] <= order[cap]:
        return result
    return GeocodeResult(
        lat=result.lat,
        lng=result.lng,
        confidence=cap,
        formatted_address=result.formatted_address,
        location_type=result.location_type,
        partial_match=result.partial_match,
        raw_status=result.raw_status,
        reason=f'capped_to_{cap.value}; {result.reason}',
    )


def get_ola_maps_api_key() -> str:
    return (
        getattr(settings, 'OLA_MAPS_API_KEY', '') or ''
    ).strip()


def _normalize_key(value: str) -> str:
    return re.sub(r'\s+', ' ', (value or '').strip().lower())


def _score_geocode_result(
    *,
    hit: dict[str, Any],
    query_address: str,
    expected_city: str = '',
    expected_state: str = '',
    expected_pincode: str = '',
) -> GeocodeResult:
    geometry = hit.get('geometry') or {}
    location = geometry.get('location') or {}
    lat = location.get('lat')
    lng = location.get('lng')
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError):
        lat_f = None
        lng_f = None

    formatted = (hit.get('formatted_address') or hit.get('name') or '').strip()
    location_type = (geometry.get('location_type') or hit.get('location_type') or '').strip()
    partial_match = bool(hit.get('partial_match'))
    types = hit.get('types') or []
    if isinstance(types, str):
        types = [types]

    normalized_formatted = _normalize_key(formatted)
    normalized_query = _normalize_key(query_address)
    city_key = _normalize_key(expected_city)
    state_key = _normalize_key(expected_state)
    pincode = (expected_pincode or '').strip()

    reason_parts: list[str] = []

    if lat_f is None or lng_f is None:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address=formatted,
            location_type=location_type,
            partial_match=partial_match,
            raw_status='no_geometry',
            reason='Geocoder returned no coordinates.',
        )

    if not coords_are_plausible(lat_f, lng_f):
        return GeocodeResult(
            lat=lat_f,
            lng=lng_f,
            confidence=GeocodeConfidence.LOW,
            formatted_address=formatted,
            location_type=location_type,
            partial_match=partial_match,
            raw_status='out_of_region',
            reason='Coordinates fall outside plausible India bounds.',
        )

    if partial_match:
        reason_parts.append('partial_match=true')

    loc_type_upper = location_type.upper()
    if loc_type_upper in {'ROOFTOP', 'RANGE_INTERPOLATED'}:
        confidence = GeocodeConfidence.HIGH
        reason_parts.append(f'location_type={location_type or "precise"}')
    elif loc_type_upper in {'GEOMETRIC_CENTER', 'APPROXIMATE'}:
        confidence = GeocodeConfidence.MEDIUM
        reason_parts.append(f'location_type={location_type or "approximate"}')
    elif any(t in {'street_address', 'premise', 'subpremise', 'establishment'} for t in types):
        confidence = GeocodeConfidence.HIGH
        reason_parts.append('types=street_or_premise')
    else:
        confidence = GeocodeConfidence.MEDIUM

    mismatch = False
    if pincode and pincode not in formatted and pincode not in normalized_query:
        mismatch = True
        reason_parts.append('pincode_not_in_result')
    if city_key and city_key not in normalized_formatted and city_key not in normalized_query:
        mismatch = True
        reason_parts.append('city_not_in_result')
    if state_key and state_key not in normalized_formatted and state_key not in normalized_query:
        mismatch = True
        reason_parts.append('state_not_in_result')

    if mismatch:
        confidence = GeocodeConfidence.LOW
    elif confidence is GeocodeConfidence.MEDIUM and normalized_query and normalized_formatted:
        if normalized_query[:20] not in normalized_formatted and normalized_formatted[:20] not in normalized_query:
            confidence = GeocodeConfidence.LOW
            reason_parts.append('formatted_address_diverges_from_query')

    if not reason_parts:
        reason_parts.append('accepted')

    return GeocodeResult(
        lat=lat_f,
        lng=lng_f,
        confidence=confidence,
        formatted_address=formatted,
        location_type=location_type,
        partial_match=partial_match,
        raw_status='ok',
        reason='; '.join(reason_parts),
    )


def geocode_address(
    address: str,
    *,
    expected_city: str = '',
    expected_state: str = '',
    expected_pincode: str = '',
    api_key: str | None = None,
    timeout_seconds: float = 10.0,
) -> GeocodeResult:
    """Forward-geocode a free-text address via Ola Maps."""
    query = (address or '').strip()
    key = (api_key or get_ola_maps_api_key()).strip()
    if not key:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status='missing_api_key',
            reason='OLA_MAPS_API_KEY is not configured.',
        )
    if not query:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status='empty_address',
            reason='Address is empty.',
        )

    try:
        response = requests.get(
            OLA_PLACES_GEOCODE_URL,
            params={'address': query, 'api_key': key},
            timeout=timeout_seconds,
            headers={'Accept': 'application/json'},
        )
    except requests.RequestException as exc:
        logger.warning('Ola geocode request failed: %s', exc)
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status='request_error',
            reason=str(exc),
        )

    if response.status_code != 200:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status=f'http_{response.status_code}',
            reason=response.text[:200],
        )

    try:
        payload = response.json()
    except ValueError:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status='invalid_json',
            reason='Response was not JSON.',
        )

    status = (payload.get('status') or '').lower()
    hits = payload.get('geocodingResults') or payload.get('results') or []
    if status and status != 'ok':
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status=status,
            reason=f'Ola status={status}',
        )
    if not hits:
        return GeocodeResult(
            lat=None,
            lng=None,
            confidence=GeocodeConfidence.FAILED,
            formatted_address='',
            location_type='',
            partial_match=False,
            raw_status='zero_results',
            reason='No geocoding results.',
        )

    return _score_geocode_result(
        hit=hits[0],
        query_address=query,
        expected_city=expected_city,
        expected_state=expected_state,
        expected_pincode=expected_pincode,
    )


def rate_limit_pause(seconds: float = DEFAULT_RATE_LIMIT_SECONDS) -> None:
    if seconds > 0:
        time.sleep(seconds)
