import { haversineDistanceKm } from '@/lib/deliveryZone';
import { getRestaurantBranchLabel } from '@/lib/restaurantBranch';
import type { RestaurantCard as CustomerRestaurantCard } from '@/types/customer';

export type RestaurantPriceTierSymbol = '₹' | '₹₹' | '₹₹₹';

export function normalizeCardDisplayText(value: string | null | undefined): string {
  return (value ?? '').trim();
}

export function getRestaurantCardCuisineChips(
  cuisineTypes: string[] | null | undefined,
  limit = 3,
): string[] {
  return (cuisineTypes ?? [])
    .map((entry) => normalizeCardDisplayText(entry))
    .filter(Boolean)
    .slice(0, limit);
}

export function getRestaurantCardLocationLabel(
  restaurant: Pick<CustomerRestaurantCard, 'branch_city' | 'locality' | 'city'>,
): string {
  return (
    normalizeCardDisplayText(restaurant.branch_city) ||
    normalizeCardDisplayText(restaurant.locality) ||
    normalizeCardDisplayText(restaurant.city)
  );
}

export function getRestaurantCardBranchLine(
  restaurant: Pick<
    CustomerRestaurantCard,
    'name' | 'branch_name' | 'branch_city' | 'locality' | 'city'
  >,
): string {
  return normalizeCardDisplayText(getRestaurantBranchLabel(restaurant));
}

/** Reject backend sort sentinels and impossible distances — never show on cards. */
export const MAX_PLAUSIBLE_RESTAURANT_DISTANCE_KM = 500;

export function isPlausibleRestaurantDistanceKm(distanceKm: number | null | undefined): boolean {
  if (distanceKm == null || Number.isNaN(Number(distanceKm))) return false;
  const km = Number(distanceKm);
  return km >= 0 && km <= MAX_PLAUSIBLE_RESTAURANT_DISTANCE_KM;
}

/** Bucket avg cost or fall back to owner-selected price_range — hide when unknown. */
export function resolveRestaurantPriceTier(
  avgCostForTwo: number | null | undefined,
  priceRange: CustomerRestaurantCard['price_range'] | null | undefined,
): RestaurantPriceTierSymbol | null {
  const avg = avgCostForTwo != null ? Number(avgCostForTwo) : NaN;
  if (!Number.isNaN(avg) && avg > 0) {
    if (avg < 300) return '₹';
    if (avg <= 700) return '₹₹';
    return '₹₹₹';
  }

  switch (priceRange) {
    case 'budget':
      return '₹';
    case 'mid':
      return '₹₹';
    case 'premium':
      return '₹₹₹';
    default:
      return null;
  }
}

export function formatRestaurantDistanceKm(distanceKm: number): string {
  if (!isPlausibleRestaurantDistanceKm(distanceKm)) return '';
  const km = Number(distanceKm);
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/** Real ETA only — never infer minutes from distance (TODO: backend listing ETA). */
export function resolveRestaurantCardEtaMinutes(
  restaurant: Pick<CustomerRestaurantCard, 'estimated_delivery_minutes' | 'delivery_time_minutes'>,
): number | null {
  const raw = restaurant.estimated_delivery_minutes ?? restaurant.delivery_time_minutes;
  if (raw == null || Number.isNaN(Number(raw)) || Number(raw) <= 0) return null;
  return Math.round(Number(raw));
}

export function resolveRestaurantCardDistanceKm(
  restaurant: Pick<
    CustomerRestaurantCard,
    'distance_km' | 'branch_latitude' | 'branch_longitude'
  >,
  userLat: number | null | undefined,
  userLng: number | null | undefined,
): number | null {
  if (isPlausibleRestaurantDistanceKm(restaurant.distance_km)) {
    return Number(restaurant.distance_km);
  }

  const branchLat = restaurant.branch_latitude;
  const branchLng = restaurant.branch_longitude;
  if (
    userLat == null ||
    userLng == null ||
    branchLat == null ||
    branchLng == null ||
    Number.isNaN(Number(branchLat)) ||
    Number.isNaN(Number(branchLng))
  ) {
    return null;
  }

  const computed = haversineDistanceKm(userLat, userLng, Number(branchLat), Number(branchLng));
  return isPlausibleRestaurantDistanceKm(computed) ? computed : null;
}

/** "25 min · 2.3 km" — omits missing segments; never fabricates ETA. */
export function formatRestaurantCardServiceLine(
  etaMinutes: number | null,
  distanceKm: number | null,
): string | null {
  const parts: string[] = [];
  if (etaMinutes != null) parts.push(`${etaMinutes} min`);
  if (distanceKm != null) {
    const label = formatRestaurantDistanceKm(distanceKm);
    if (label) parts.push(label);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
