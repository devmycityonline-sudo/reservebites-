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

export function getRestaurantDetailPath(slug: string, branchId: number): string {
  return `/restaurant/${slug}?branch=${branchId}`;
}
