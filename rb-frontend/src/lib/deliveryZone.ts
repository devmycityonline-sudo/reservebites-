import { LOCALITY_TO_PARENT_CITY } from '@/lib/reverseGeocode';

/** Matches rb.delivery_zone_services.DEFAULT_DELIVERY_RADIUS_KM */
export const DEFAULT_DELIVERY_RADIUS_KM = 7;

function normalizeCityName(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

function parentCityName(value: string | null | undefined): string {
  const normalized = normalizeCityName(value);
  if (!normalized) return '';
  const mapped = LOCALITY_TO_PARENT_CITY[normalized];
  return mapped ? mapped.toLowerCase() : normalized;
}

/** Same token set used by backend delivery_zone_services.location_match_tokens. */
export function locationMatchTokens(
  ...values: Array<string | null | undefined>
): Set<string> {
  const tokens = new Set<string>();
  for (const value of values) {
    const normalized = normalizeCityName(value);
    if (!normalized) continue;
    tokens.add(normalized);
    const parent = parentCityName(normalized);
    if (parent) tokens.add(parent);
  }
  tokens.delete('');
  return tokens;
}

/**
 * True when address city/area tokens overlap branch or restaurant city
 * (after locality→parent normalization). Blank branch+restaurant cities = false.
 */
export function addressMatchesDeliveryCity(
  address: { city?: string | null; area?: string | null },
  branchCity?: string | null,
  restaurantCity?: string | null,
): boolean {
  const addrTokens = locationMatchTokens(address.city, address.area);
  const allowedTokens = locationMatchTokens(branchCity, restaurantCity);
  if (!addrTokens.size || !allowedTokens.size) return false;
  for (const token of addrTokens) {
    if (allowedTokens.has(token)) return true;
  }
  return false;
}

export type DeliveryZoneContext = {
  branchCity?: string | null;
  restaurantCity?: string | null;
  branchLatitude?: number | null;
  branchLongitude?: number | null;
  branchDeliveryRadiusKm?: number | null;
  restaurantDeliveryRadiusKm?: number | null;
};

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const radiusEarthKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return radiusEarthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function effectiveDeliveryRadiusKm(ctx: DeliveryZoneContext): number {
  if (ctx.branchDeliveryRadiusKm != null && !Number.isNaN(Number(ctx.branchDeliveryRadiusKm))) {
    return Number(ctx.branchDeliveryRadiusKm);
  }
  if (
    ctx.restaurantDeliveryRadiusKm != null &&
    !Number.isNaN(Number(ctx.restaurantDeliveryRadiusKm))
  ) {
    return Number(ctx.restaurantDeliveryRadiusKm);
  }
  return DEFAULT_DELIVERY_RADIUS_KM;
}

function toCoord(value: number | string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Mirrors backend validate_delivery_zone_fields:
 * - city tokens must match
 * - when both branch and address have coordinates, distance must be ≤ radius
 * - when coords missing on either side, city-only (current BE behavior)
 */
export function addressInDeliveryZone(
  address: {
    city?: string | null;
    area?: string | null;
    latitude?: number | string | null;
    longitude?: number | string | null;
  },
  ctx: DeliveryZoneContext,
): boolean {
  if (!addressMatchesDeliveryCity(address, ctx.branchCity, ctx.restaurantCity)) {
    return false;
  }

  const branchLat = toCoord(ctx.branchLatitude);
  const branchLng = toCoord(ctx.branchLongitude);
  const addrLat = toCoord(address.latitude);
  const addrLng = toCoord(address.longitude);

  if (branchLat == null || branchLng == null || addrLat == null || addrLng == null) {
    return true;
  }

  const distanceKm = haversineDistanceKm(branchLat, branchLng, addrLat, addrLng);
  return distanceKm <= effectiveDeliveryRadiusKm(ctx);
}

export function preferInZoneAddressId(
  addresses: Array<{
    id: number;
    city?: string | null;
    area?: string | null;
    latitude?: number | string | null;
    longitude?: number | string | null;
    is_default?: boolean;
  }>,
  preferredId: number | null | undefined,
  zone: DeliveryZoneContext,
): number | null {
  if (!addresses.length) return null;

  const inZone = addresses.filter((a) => addressInDeliveryZone(a, zone));

  if (preferredId != null) {
    const preferred = addresses.find((a) => a.id === preferredId);
    if (preferred && addressInDeliveryZone(preferred, zone)) {
      return preferred.id;
    }
  }

  const defaultInZone = inZone.find((a) => a.is_default);
  if (defaultInZone) return defaultInZone.id;
  if (inZone[0]) return inZone[0].id;
  return null;
}
