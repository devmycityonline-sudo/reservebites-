import type { LocationData } from "@/lib/locationTypes";
import { PLACEHOLDER_LOCATION_LABELS } from "@/lib/reverseGeocode";
import type { RestaurantCard } from "@/types/customer";

/** Resolve the user's requested browse city (URL param or saved location only — never fallback state). */
export function resolveListingBrowseCity(
  urlCity: string | null | undefined,
  location: LocationData | null,
): string | undefined {
  const explicit = urlCity?.trim();
  if (explicit) return explicit;

  const fromLocation = location?.city?.trim();
  if (!fromLocation || PLACEHOLDER_LOCATION_LABELS.has(fromLocation.toLowerCase())) {
    return undefined;
  }
  return fromLocation;
}

/** Client-side guard: keep cards aligned with the active city scope. */
export function restaurantMatchesBrowseCity(restaurant: RestaurantCard, city: string): boolean {
  const needle = city.trim().toLowerCase();
  if (!needle) return true;

  const fields = [restaurant.branch_city, restaurant.city, restaurant.locality]
    .map((value) => (value || "").trim().toLowerCase())
    .filter(Boolean);

  return fields.some(
    (field) => field === needle || field.includes(needle) || needle.includes(field),
  );
}

export function filterRestaurantsToBrowseCity(
  restaurants: RestaurantCard[],
  city: string | undefined,
  options: { allowAllCities: boolean },
): RestaurantCard[] {
  if (options.allowAllCities || !city?.trim()) return restaurants;
  return restaurants.filter((restaurant) => restaurantMatchesBrowseCity(restaurant, city));
}
