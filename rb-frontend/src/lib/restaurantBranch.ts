import type { RestaurantCard } from '@/types/customer';

export function getRestaurantBranchLabel(
  restaurant: Pick<RestaurantCard, 'name' | 'branch_name' | 'branch_city' | 'locality' | 'city'>,
): string {
  const city = restaurant.branch_city || restaurant.locality || restaurant.city;
  const branchName = restaurant.branch_name?.trim() ?? '';

  if (branchName && branchName.toLowerCase() !== restaurant.name.trim().toLowerCase()) {
    return city ? `${branchName} · ${city}` : branchName;
  }

  return city;
}

export function getRestaurantCardKey(restaurant: Pick<RestaurantCard, 'id' | 'branch_id'>): string {
  return `${restaurant.id}-${restaurant.branch_id}`;
}

export function getRestaurantDetailPath(
  slug: string,
  branchId: number,
  options?: { mode?: string; offer?: string; item?: number | string },
): string {
  const params = new URLSearchParams();
  params.set('branch', String(branchId));
  if (options?.mode) params.set('mode', options.mode);
  if (options?.offer) params.set('offer', options.offer);
  if (options?.item != null && String(options.item).trim() !== '') {
    params.set('item', String(options.item));
  }
  return `/restaurant/${slug}?${params.toString()}`;
}

export function getRestaurantOffersPath(
  slug: string,
  branchId: number,
  options?: { mode?: string },
): string {
  const params = new URLSearchParams();
  params.set('branch', String(branchId));
  if (options?.mode) params.set('mode', options.mode);
  return `/restaurant/${slug}/offers?${params.toString()}`;
}
