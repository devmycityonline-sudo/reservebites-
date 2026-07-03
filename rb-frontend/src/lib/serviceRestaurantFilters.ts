import type { RestaurantCard } from "@/types/customer";
import { restaurantRatingValue } from "@/lib/restaurantRating";

export type BasicFilterId = "all" | "rating" | "veg" | "fast" | "budget" | "open" | "offers";
export type SortId = "relevance" | "rating" | "fastest" | "costLow";

export function applyBasicRestaurantFilter(
  restaurants: RestaurantCard[],
  filter: BasicFilterId,
  options?: { restaurantIdsWithOffers?: Set<number> },
): RestaurantCard[] {
  const offerIds = options?.restaurantIdsWithOffers;
  return restaurants.filter((restaurant) => {
    switch (filter) {
      case "rating":
        return restaurantRatingValue(restaurant.avg_rating) >= 4;
      case "veg":
        return restaurant.cuisine_types.some((cuisine) => cuisine.toLowerCase().includes("veg"));
      case "budget":
        return (restaurant.avg_cost_for_two ?? 999) <= 400;
      case "open":
        return restaurant.is_open_now;
      case "offers":
        return offerIds ? offerIds.has(restaurant.id) : false;
      case "fast":
        return restaurant.is_open_now;
      default:
        return true;
    }
  });
}

export function sortServiceRestaurants(
  restaurants: RestaurantCard[],
  sortBy: SortId,
): RestaurantCard[] {
  const sorted = [...restaurants];

  switch (sortBy) {
    case "rating":
      sorted.sort(
        (a, b) => restaurantRatingValue(b.avg_rating) - restaurantRatingValue(a.avg_rating),
      );
      break;
    case "costLow":
      sorted.sort((a, b) => (a.avg_cost_for_two ?? 0) - (b.avg_cost_for_two ?? 0));
      break;
    default:
      break;
  }

  return sorted;
}

export function getRestaurantCuisines(restaurants: RestaurantCard[]): string[] {
  return [...new Set(restaurants.flatMap((restaurant) => restaurant.cuisine_types))].sort();
}
