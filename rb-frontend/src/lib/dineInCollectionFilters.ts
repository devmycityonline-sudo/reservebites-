import type { RestaurantCard } from "@/types/customer";

export type DineCollectionId =
  | "premium-evenings"
  | "family-favorites"
  | "rooftop-vibes"
  | "luxury-table"
  | "best-deals"
  | "open-now";

export function filterRestaurantsForDineCollection(
  restaurants: RestaurantCard[],
  collectionId: string,
  options?: { offerRestaurantIds?: Set<number> },
): RestaurantCard[] {
  switch (collectionId) {
    case "premium-evenings":
      return restaurants.filter((restaurant) => (restaurant.avg_cost_for_two ?? 0) >= 900);
    case "family-favorites":
      return restaurants.filter((restaurant) =>
        restaurant.cuisine_types.some((cuisine) =>
          ["North Indian", "South Indian"].some((label) => cuisine.includes(label)),
        ),
      );
    case "rooftop-vibes":
      return restaurants.filter((restaurant) =>
        /outdoor|rooftop|patio/i.test(restaurant.branch_name),
      );
    case "luxury-table":
      return restaurants.filter((restaurant) => (restaurant.avg_cost_for_two ?? 0) > 1000);
    case "best-deals":
      return restaurants.filter((restaurant) => options?.offerRestaurantIds?.has(restaurant.id) ?? false);
    case "open-now":
      return restaurants.filter((restaurant) => restaurant.is_open_now);
    default:
      return restaurants;
  }
}
