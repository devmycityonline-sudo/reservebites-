import { LOCALITY_TO_PARENT_CITY } from '@/lib/reverseGeocode';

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

export function preferInZoneAddressId(
  addresses: Array<{ id: number; city?: string | null; area?: string | null; is_default?: boolean }>,
  preferredId: number | null | undefined,
  branchCity?: string | null,
  restaurantCity?: string | null,
): number | null {
  if (!addresses.length) return null;

  const inZone = addresses.filter((a) =>
    addressMatchesDeliveryCity(a, branchCity, restaurantCity),
  );

  if (preferredId != null) {
    const preferred = addresses.find((a) => a.id === preferredId);
    if (preferred && addressMatchesDeliveryCity(preferred, branchCity, restaurantCity)) {
      return preferred.id;
    }
  }

  const defaultInZone = inZone.find((a) => a.is_default);
  if (defaultInZone) return defaultInZone.id;
  if (inZone[0]) return inZone[0].id;
  return null;
}
