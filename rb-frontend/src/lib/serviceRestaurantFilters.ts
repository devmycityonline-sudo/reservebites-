import type { RestaurantCard } from "@/types/customer";
import type { RestaurantListParams } from "@/types/customer";
import { restaurantRatingValue } from "@/lib/restaurantRating";

export type BasicFilterId =
  | "all"
  | "rating"
  | "veg"
  | "fast"
  | "budget"
  | "open"
  | "offers"
  | "free_delivery"
  | "non_veg";
export type SortId = "relevance" | "rating" | "distance" | "fastest" | "costLow" | "costHigh";

export const DELIVERY_SORT_OPTIONS: Array<{ id: SortId; label: string }> = [
  { id: "relevance", label: "Relevance" },
  { id: "rating", label: "Top Rated" },
  { id: "distance", label: "Distance" },
  { id: "costLow", label: "Price: Low to High" },
  { id: "costHigh", label: "Price: High to Low" },
  { id: "fastest", label: "Delivery Time" },
];

const BUDGET_MAX_MENU_PRICE = 200;
const RATING_MIN = 4;

/** Map delivery listing chip selections to public restaurant API query params (AND semantics). */
export function listingFiltersToApiParams(
  filters: ReadonlySet<BasicFilterId>,
  sortBy: SortId,
  cuisines: string[] = [],
): Partial<RestaurantListParams> {
  const params: Partial<RestaurantListParams> = {};

  if (filters.has("rating")) params.min_rating = RATING_MIN;
  if (filters.has("veg")) params.pure_veg = true;
  else if (filters.has("non_veg")) params.has_non_veg = true;
  if (filters.has("fast")) params.fast_delivery = true;
  if (filters.has("budget")) params.max_menu_price = BUDGET_MAX_MENU_PRICE;
  if (filters.has("open")) params.is_open_now = true;
  if (filters.has("offers")) params.has_offers = true;
  if (filters.has("free_delivery")) params.has_free_delivery = true;

  if (cuisines.length > 0) params.cuisine = cuisines.join(",");

  // Always send sort so changing options re-fetches with an explicit ordering key.
  if (sortBy === "rating") params.sort = "rating";
  else if (sortBy === "distance") params.sort = "distance";
  else if (sortBy === "fastest") params.sort = "fastest";
  else if (sortBy === "costLow") params.sort = "cost_low";
  else if (sortBy === "costHigh") params.sort = "cost_high";
  else params.sort = "relevance";

  return params;
}

export function isAllFiltersCleared(filters: ReadonlySet<BasicFilterId>): boolean {
  return filters.size === 0;
}

export function hasActiveDiscoveryFilters(
  filters: ReadonlySet<BasicFilterId>,
  cuisines: string[] = [],
): boolean {
  return filters.size > 0 || cuisines.length > 0;
}

/** Client-side fallback used by Takeaway / Drive-through until they adopt API filters. */
export function applyBasicRestaurantFilter(
  restaurants: RestaurantCard[],
  filter: BasicFilterId,
): RestaurantCard[] {
  return restaurants.filter((restaurant) => {
    switch (filter) {
      case "rating":
        return restaurantRatingValue(restaurant.avg_rating) >= RATING_MIN;
      case "veg":
        return restaurant.cuisine_types.some((cuisine) => cuisine.toLowerCase().includes("veg"));
      case "budget":
        return (restaurant.avg_cost_for_two ?? 999) <= 400;
      case "open":
        return restaurant.is_open_now;
      case "offers":
        return Boolean(restaurant.offer_badge);
      case "fast":
        return restaurant.is_open_now;
      default:
        return true;
    }
  });
}

/** Client-side fallback sort used outside Delivery listing. */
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
    case "distance":
    case "fastest":
      // Delivery listing sorts these server-side; RestaurantCard has no stable local fields.
      break;
    case "costLow":
      sorted.sort((a, b) => (a.avg_cost_for_two ?? 0) - (b.avg_cost_for_two ?? 0));
      break;
    case "costHigh":
      sorted.sort((a, b) => (b.avg_cost_for_two ?? 0) - (a.avg_cost_for_two ?? 0));
      break;
    default:
      break;
  }

  return sorted;
}

export function getRestaurantCuisines(restaurants: RestaurantCard[]): string[] {
  return [...new Set(restaurants.flatMap((restaurant) => restaurant.cuisine_types))].sort();
}
