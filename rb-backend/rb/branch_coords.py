"""Branch coordinate helpers — validation, address assembly, approval checks."""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from rb.models import Branch

INDIA_LAT_RANGE = (6.0, 38.0)
INDIA_LNG_RANGE = (68.0, 98.0)
MAPS_LINK_COORD_RE = re.compile(
    r'(?:[?&]q=|@)\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)',
    re.IGNORECASE,
)
PINCODE_FORMAT_RE = re.compile(r'^\d{6}$')

# Obvious test / junk tokens seen in live branch data.
PLACEHOLDER_STREET_EXACT = frozenset({
    'name', 'hdj', 'test', 'asdf', 'asdfg', 'qwerty', 'abc', 'xyz', 'foo', 'bar',
    'dummy', 'sample', 'nikol', 'addr', 'address', 'na', 'nil', 'none', 'null',
    'm', 'b2', 'x', 'xx', 'xxx',
})
PLACEHOLDER_STREET_PATTERN = re.compile(
    r'^(?:add(?:ress)?\s*\d*|test\s*\d*|sample\s*\d*)$',
    re.IGNORECASE,
)
STREET_INDICATOR_RE = re.compile(
    r'\d|(?:road|rd|street|st|lane|ln|avenue|ave|marg|nagar|colony|'
    r'society|highway|hwy|cross|chowk|phase|sector|plot|floor|flat|'
    r'shop|near|opposite|behind|tower|plaza|complex|building|bldg|'
    r'village|taluka|district|pincode|pin\s*\d)',
    re.IGNORECASE,
)


class AddressQuality(str, Enum):
    OK = 'ok'
    PLACEHOLDER_SKIPPED = 'placeholder_skipped'
    CITY_ONLY = 'city_only'


@dataclass(frozen=True)
class AddressQualityAssessment:
    quality: AddressQuality
    reasons: tuple[str, ...]

    @property
    def label(self) -> str:
        if self.quality is AddressQuality.PLACEHOLDER_SKIPPED:
            return 'skipped — needs real address'
        if self.quality is AddressQuality.CITY_ONLY:
            return 'city-level only — needs real address'
        return 'ok'


def _to_float(value) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def coords_are_plausible(lat: float, lng: float) -> bool:
    return (
        INDIA_LAT_RANGE[0] <= lat <= INDIA_LAT_RANGE[1]
        and INDIA_LNG_RANGE[0] <= lng <= INDIA_LNG_RANGE[1]
    )


def branch_has_valid_coords(branch: Branch) -> bool:
    lat = _to_float(branch.latitude)
    lng = _to_float(branch.longitude)
    if lat is None or lng is None:
        return False
    if lat == 0 and lng == 0:
        return False
    return -90 <= lat <= 90 and -180 <= lng <= 180


def parse_coords_from_maps_link(url: str) -> tuple[float, float] | None:
    raw = (url or '').strip()
    if not raw:
        return None
    match = MAPS_LINK_COORD_RE.search(raw)
    if not match:
        return None
    lat = _to_float(match.group(1))
    lng = _to_float(match.group(2))
    if lat is None or lng is None:
        return None
    if lat == 0 and lng == 0:
        return None
    return lat, lng


def branch_has_usable_geocode_address(branch: Branch) -> bool:
    return bool(build_branch_geocode_address(branch))


def build_branch_geocode_address(branch: Branch) -> str:
    """Best-effort single-line address for forward geocoding."""
    line1 = (branch.address_line1 or '').strip()
    line2 = (branch.address_line2 or '').strip()
    locality = (branch.locality or '').strip()
    legacy = (branch.address or '').strip()
    city = (branch.city or '').strip()
    state = (branch.state or '').strip()
    pincode = (branch.pincode or '').strip()

    street = line1 or locality or (legacy.split(',')[0].strip() if legacy else '')
    parts: list[str] = []
    if street:
        parts.append(street)
    if line2 and line2.lower() not in street.lower():
        parts.append(line2)
    if locality and locality.lower() not in street.lower():
        parts.append(locality)
    if city:
        parts.append(city)
    if state:
        parts.append(state)
    if pincode:
        parts.append(pincode)
    parts.append('India')
    return ', '.join(dict.fromkeys(p for p in parts if p))


def decimal_coords(lat: float, lng: float) -> tuple[Decimal, Decimal]:
    return Decimal(str(round(lat, 7))), Decimal(str(round(lng, 7)))


def branches_missing_coordinates(restaurant) -> list[str]:
    """Return branch names that lack valid coordinates (non-warehouse only)."""
    missing: list[str] = []
    for branch in restaurant.branches.filter(is_warehouse=False):
        if not branch_has_valid_coords(branch):
            missing.append(branch.name or branch.branch_code)
    return missing


def primary_street_line(branch: Branch) -> str:
    line1 = (branch.address_line1 or '').strip()
    locality = (branch.locality or '').strip()
    legacy = (branch.address or '').strip()
    if line1:
        return line1
    if locality:
        return locality
    if legacy:
        return legacy.split(',')[0].strip()
    return ''


def pincode_format_invalid(pincode: str) -> str | None:
    """Return a reason string when pincode is present but clearly invalid."""
    pin = (pincode or '').strip()
    if not pin:
        return None
    if not PINCODE_FORMAT_RE.match(pin):
        return 'pincode_not_six_digits'
    if pin[0] in '09':
        return 'pincode_first_digit_out_of_range'
    return None


def pincode_lookup_invalid(pincode: str) -> str | None:
    """When lookup is available, reject pincodes India Post does not recognize."""
    pin = (pincode or '').strip()
    if not pin or pincode_format_invalid(pin):
        return None
    from rb.india_pincode_lookup import india_pincode_exists

    exists = india_pincode_exists(pin)
    if exists is False:
        return 'pincode_not_in_india_post'
    return None


def street_line_is_placeholder(street: str) -> tuple[bool, str]:
    normalized = re.sub(r'\s+', ' ', (street or '').strip().lower())
    if not normalized:
        return False, ''
    if len(normalized) < 4:
        return True, 'street_too_short'
    if normalized in PLACEHOLDER_STREET_EXACT:
        return True, 'known_placeholder_token'
    if PLACEHOLDER_STREET_PATTERN.match(normalized):
        return True, 'placeholder_pattern'
    words = normalized.split()
    if len(words) == 1 and not STREET_INDICATOR_RE.search(normalized):
        if len(normalized) < 8:
            return True, 'single_word_without_street_indicators'
    return False, ''


def is_city_only_address(branch: Branch) -> bool:
    """True when the query is essentially city/state/country with no street or area."""
    street = primary_street_line(branch)
    line2 = (branch.address_line2 or '').strip()
    city = (branch.city or '').strip().lower()
    if line2:
        return False
    if not street:
        return bool((branch.city or '').strip())
    if city and street.lower() == city:
        return True
    return False


def assess_branch_address_quality(
    branch: Branch,
    *,
    verify_pincode_lookup: bool = True,
) -> AddressQualityAssessment:
    """Pre-geocoding address quality gate."""
    reasons: list[str] = []
    street = primary_street_line(branch)
    city = (branch.city or '').strip()

    if not street and not city:
        return AddressQualityAssessment(
            quality=AddressQuality.PLACEHOLDER_SKIPPED,
            reasons=('no_street_or_city',),
        )

    built = build_branch_geocode_address(branch).strip().lower()
    if built in {'india', ''}:
        return AddressQualityAssessment(
            quality=AddressQuality.PLACEHOLDER_SKIPPED,
            reasons=('no_geocodable_location',),
        )

    pin_reason = pincode_format_invalid(branch.pincode or '')
    if pin_reason:
        reasons.append(pin_reason)
    elif verify_pincode_lookup:
        lookup_reason = pincode_lookup_invalid(branch.pincode or '')
        if lookup_reason:
            reasons.append(lookup_reason)

    is_placeholder, placeholder_reason = street_line_is_placeholder(street)
    if is_placeholder:
        reasons.append(placeholder_reason)

    if reasons:
        return AddressQualityAssessment(
            quality=AddressQuality.PLACEHOLDER_SKIPPED,
            reasons=tuple(dict.fromkeys(reasons)),
        )

    if is_city_only_address(branch):
        return AddressQualityAssessment(
            quality=AddressQuality.CITY_ONLY,
            reasons=('city_only_query',),
        )

    return AddressQualityAssessment(quality=AddressQuality.OK, reasons=())
