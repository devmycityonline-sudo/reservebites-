export function getPublicMenuPath(restaurantSlug: string, branchId: number) {
  return `/menu/${encodeURIComponent(restaurantSlug)}/${branchId}`;
}
