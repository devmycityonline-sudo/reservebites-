"""Delivery address zone checks for customer checkout."""

from __future__ import annotations

import math
from decimal import Decimal

from rb.models import Branch, CustomerAddress, Restaurant

DEFAULT_DELIVERY_RADIUS_KM = 7


def normalize_city_name(value: str | None) -> str:
    return (value or '').strip().casefold()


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


def effective_delivery_radius_km(branch: Branch, restaurant: Restaurant) -> int:
    if branch.delivery_radius_km is not None:
        return branch.delivery_radius_km
    if restaurant.delivery_radius_km is not None:
        return restaurant.delivery_radius_km
    return DEFAULT_DELIVERY_RADIUS_KM


def _city_match_error(
    address: CustomerAddress,
    branch: Branch,
    restaurant: Restaurant,
) -> str | None:
    addr_city = normalize_city_name(address.city)
    if not addr_city:
        return 'Delivery address must include a city.'

    allowed_cities = {
        city
        for city in (
            normalize_city_name(branch.city),
            normalize_city_name(restaurant.city),
        )
        if city
    }
    if allowed_cities and addr_city not in allowed_cities:
        return 'This restaurant does not deliver to your address city.'
    return None


def validate_delivery_address_zone(
    address: CustomerAddress,
    branch: Branch,
    restaurant: Restaurant,
) -> str | None:
    """
    Return an error message when the address is outside the restaurant's deliverable zone.
    Uses haversine radius when branch coordinates exist; otherwise falls back to city match.
    """
    if _has_coordinates(branch.latitude, branch.longitude):
        radius_km = effective_delivery_radius_km(branch, restaurant)
        if _has_coordinates(address.latitude, address.longitude):
            distance_km = haversine_distance_km(
                float(branch.latitude),
                float(branch.longitude),
                float(address.latitude),
                float(address.longitude),
            )
            if distance_km > radius_km:
                return 'This restaurant does not deliver to your address.'
            return None
        return _city_match_error(address, branch, restaurant)

    return _city_match_error(address, branch, restaurant)
