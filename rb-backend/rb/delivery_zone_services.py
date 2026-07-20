"""Delivery address zone checks for customer checkout."""

from __future__ import annotations

import math
from decimal import Decimal
from typing import Any

from rb.models import Branch, CustomerAddress, Restaurant

DEFAULT_DELIVERY_RADIUS_KM = 7

# Phone GPS is rarely precise to <15–20 m (indoors often worse). Laptop Wi‑Fi
# geolocation vs phone GPS can also differ by 50–150 m even when devices are
# side by side — tight restaurant radii (e.g. 10 m) need a practical buffer.
WALKIN_GPS_MIN_BUFFER_M = 50.0
WALKIN_GPS_MAX_ACCURACY_M = 150.0

# Geocoders often store localities / spellings as "city". Map them to the parent city
# used on restaurant/branch records so metro deliveries are not wrongly rejected.
LOCALITY_TO_PARENT_CITY = {
    # Ahmedabad metro (incl. Sarkhej / Makarba)
    'ahmedabad': 'ahmedabad',
    'amdavad': 'ahmedabad',
    'ahemdabad': 'ahmedabad',
    'ahmadabad': 'ahmedabad',
    'sarkhej': 'ahmedabad',
    'makarba': 'ahmedabad',
    'bopal': 'ahmedabad',
    'thaltej': 'ahmedabad',
    'satellite': 'ahmedabad',
    'saitelite': 'ahmedabad',
    'vastrapur': 'ahmedabad',
    'navrangpura': 'ahmedabad',
    'maninagar': 'ahmedabad',
    'chandkheda': 'ahmedabad',
    'paldi': 'ahmedabad',
    'bodakdev': 'ahmedabad',
    'sg highway': 'ahmedabad',
    'prahlad nagar': 'ahmedabad',
    'prahladnagar': 'ahmedabad',
    'gota': 'ahmedabad',
    'ambli': 'ahmedabad',
    'shela': 'ahmedabad',
    'memnagar': 'ahmedabad',
    'naranpura': 'ahmedabad',
    'ellisbridge': 'ahmedabad',
    'isanpur': 'ahmedabad',
    'vatva': 'ahmedabad',
    'naroda': 'ahmedabad',
    'chandlodia': 'ahmedabad',
    'science city': 'ahmedabad',
    'juhapura': 'ahmedabad',
    'vasna': 'ahmedabad',
    'nehrunagar': 'ahmedabad',
    'nehru nagar': 'ahmedabad',
}


BRANCH_CITY_NOT_CONFIGURED = (
    'This restaurant has not configured a delivery city. Delivery is unavailable.'
)
ADDRESS_CITY_REQUIRED = 'Delivery address must include a city.'
ADDRESS_CITY_MISMATCH = 'This restaurant does not deliver to your address city.'
ADDRESS_OUTSIDE_RADIUS = 'This restaurant does not deliver to your address.'
WALKIN_LOCATION_REQUIRED = (
    'Location is required to join this queue. Enable GPS and try again.'
)
WALKIN_OUTSIDE_RADIUS = (
    'Please be within the restaurant radius to join the walk-in queue.'
)
WALKIN_BRANCH_LOCATION_MISSING = (
    'This restaurant has not set its map location yet. Ask staff for help.'
)


def normalize_city_name(value: str | None) -> str:
    return (value or '').strip().casefold()


def parent_city_name(value: str | None) -> str:
    """Normalize a city/locality string to its deliverable parent city when known."""
    normalized = normalize_city_name(value)
    if not normalized:
        return ''
    return LOCALITY_TO_PARENT_CITY.get(normalized, normalized)


def location_match_tokens(*values: str | None) -> set[str]:
    """Tokens used for city matching (raw locality + parent city when mapped)."""
    tokens: set[str] = set()
    for value in values:
        normalized = normalize_city_name(value)
        if not normalized:
            continue
        tokens.add(normalized)
        tokens.add(parent_city_name(normalized))
    tokens.discard('')
    return tokens


def haversine_distance_km(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Great-circle distance between two WGS84 points in kilometres."""
    radius_earth_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return radius_earth_km * c


def _has_coordinates(latitude: Decimal | float | None, longitude: Decimal | float | None) -> bool:
    return latitude is not None and longitude is not None


def effective_delivery_radius_km(branch: Branch, restaurant: Restaurant) -> float:
    if branch.delivery_radius_km is not None:
        return float(branch.delivery_radius_km)
    if restaurant.delivery_radius_km is not None:
        return float(restaurant.delivery_radius_km)
    return float(DEFAULT_DELIVERY_RADIUS_KM)


def effective_restaurant_radius_m(branch: Branch, restaurant: Restaurant) -> float:
    """Walk-in / on-prem radius in meters."""
    if getattr(restaurant, 'restaurant_radius_m', None) is not None:
        return float(restaurant.restaurant_radius_m)
    # Fallback: convert delivery km → meters until owner sets restaurant radius.
    return effective_delivery_radius_km(branch, restaurant) * 1000.0


def walkin_allowed_radius_m(radius_m: float, accuracy_m: float | None = None) -> float:
    """
    Effective geofence radius: owner radius + GPS uncertainty.

    Uses reported device accuracy when available, with a minimum buffer so a
    10 m setting does not falsely reject guests standing at the restaurant.
    """
    accuracy = 0.0
    if accuracy_m is not None:
        try:
            accuracy = float(accuracy_m)
        except (TypeError, ValueError):
            accuracy = 0.0
    if accuracy < 0:
        accuracy = 0.0
    accuracy = min(accuracy, WALKIN_GPS_MAX_ACCURACY_M)
    return float(radius_m) + max(accuracy, WALKIN_GPS_MIN_BUFFER_M)


def city_match_error(
    *,
    address_city: str | None,
    address_area: str | None,
    branch: Branch,
    restaurant: Restaurant,
) -> str | None:
    """Return an error when address city tokens do not match branch/restaurant cities."""
    addr_tokens = location_match_tokens(address_city, address_area)
    if not addr_tokens:
        return ADDRESS_CITY_REQUIRED

    allowed_tokens = location_match_tokens(branch.city, restaurant.city)
    # Blank branch+restaurant city must never silently pass every address.
    if not allowed_tokens:
        return BRANCH_CITY_NOT_CONFIGURED
    if addr_tokens.isdisjoint(allowed_tokens):
        return ADDRESS_CITY_MISMATCH
    return None


def _city_match_error(
    address: CustomerAddress,
    branch: Branch,
    restaurant: Restaurant,
) -> str | None:
    return city_match_error(
        address_city=address.city,
        address_area=getattr(address, 'area', None),
        branch=branch,
        restaurant=restaurant,
    )


def validate_delivery_zone_fields(
    *,
    branch: Branch,
    restaurant: Restaurant,
    city: str | None,
    area: str | None = '',
    latitude: Any = None,
    longitude: Any = None,
) -> str | None:
    """
    Zone check from primitive fields (customer address or POS free-text delivery).

    When both branch and address have coordinates, radius AND city must pass.
    """
    city_error = city_match_error(
        address_city=city,
        address_area=area,
        branch=branch,
        restaurant=restaurant,
    )

    if _has_coordinates(branch.latitude, branch.longitude) and _has_coordinates(
        latitude, longitude
    ):
        radius_km = effective_delivery_radius_km(branch, restaurant)
        distance_km = haversine_distance_km(
            float(branch.latitude),
            float(branch.longitude),
            float(latitude),
            float(longitude),
        )
        if distance_km > radius_km:
            return ADDRESS_OUTSIDE_RADIUS
        # Coords in radius still require city/token match (no cross-city bypass).
        return city_error

    return city_error


def validate_delivery_address_zone(
    address: CustomerAddress,
    branch: Branch,
    restaurant: Restaurant,
) -> str | None:
    """
    Return an error message when the address is outside the restaurant's deliverable zone.
    Uses haversine radius when both sides have coordinates, always paired with city match.
    """
    return validate_delivery_zone_fields(
        branch=branch,
        restaurant=restaurant,
        city=address.city,
        area=getattr(address, 'area', None),
        latitude=address.latitude,
        longitude=address.longitude,
    )


def validate_walkin_proximity(
    *,
    branch: Branch,
    restaurant: Restaurant,
    latitude: Any = None,
    longitude: Any = None,
    accuracy_m: Any = None,
) -> str | None:
    """
    Ensure a walk-in guest is physically near the branch using the owner-defined
    restaurant radius. City matching is not used (queue is on-prem / nearby only).
    """
    if not _has_coordinates(branch.latitude, branch.longitude):
        return WALKIN_BRANCH_LOCATION_MISSING

    if not _has_coordinates(latitude, longitude):
        return WALKIN_LOCATION_REQUIRED

    radius_m = effective_restaurant_radius_m(branch, restaurant)
    allowed_m = walkin_allowed_radius_m(radius_m, accuracy_m)
    distance_km = haversine_distance_km(
        float(branch.latitude),
        float(branch.longitude),
        float(latitude),
        float(longitude),
    )
    distance_m = distance_km * 1000.0
    if distance_m > allowed_m:
        shown_radius = int(radius_m) if radius_m >= 1 else round(radius_m, 1)
        shown_distance = int(round(distance_m))
        return (
            f'{WALKIN_OUTSIDE_RADIUS} '
            f'(within {shown_radius} m; you are about {shown_distance} m away).'
        )
    return None


def walkin_geofence_payload(branch: Branch, restaurant: Restaurant) -> dict[str, Any]:
    """Public fields so the client can mirror the walk-in proximity check."""
    return {
        'latitude': float(branch.latitude) if branch.latitude is not None else None,
        'longitude': float(branch.longitude) if branch.longitude is not None else None,
        'restaurant_radius_m': effective_restaurant_radius_m(branch, restaurant),
        'delivery_radius_km': effective_delivery_radius_km(branch, restaurant),
        'geofence_ready': _has_coordinates(branch.latitude, branch.longitude),
    }
