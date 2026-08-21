import { useEffect, useState } from "react";

import { useLocation2 } from "@/components/location/LocationContext";
import {
  buildCityBrowseFallbackState,
  traceCityFilterFallback,
} from "@/lib/cityFilterFallback";
import { getBranchCities } from "@/lib/branchCitiesCache";
import { PLACEHOLDER_LOCATION_LABELS, resolveCanonicalCity } from "@/lib/reverseGeocode";
import { publicApi } from "@/services/customerApi";
import type { RestaurantCard, RestaurantListParams } from "@/types/customer";

/** @deprecated use cityBrowseFallback from LocationContext */
export const CITY_FILTER_UNCONFIRMED_MESSAGE =
  "Showing all restaurants — couldn't confirm your area";

function resolveCityFilter(city?: string): string | undefined {
  const trimmed = city?.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_LOCATION_LABELS.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

export function restaurantOffersService(restaurant: RestaurantCard, serviceType: string): boolean {
  const normalized = serviceType.toLowerCase().replace("-", "_");
  const supported = restaurant.supported_order_modes?.map((mode) => mode.toLowerCase());
  if (supported?.length) {
    return supported.includes(normalized);
  }
  if (normalized === "takeaway") {
    const types = (restaurant.service_types ?? []).map((t) => t.toLowerCase());
    return (restaurant.accepts_takeaway ?? false) && types.includes("takeaway");
  }
  const types = (restaurant.service_types ?? []).map((t) => t.toLowerCase());
  if (!types.length) return false;
  return types.includes(normalized);
}

type UseServiceRestaurantsOptions = {
  listingParams?: Partial<RestaurantListParams>;
  lat?: number;
  lng?: number;
};

export function useServiceRestaurants(
  serviceType: string,
  city?: string,
  options?: UseServiceRestaurantsOptions,
) {
  const { setCityBrowseFallback } = useLocation2();
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [cityFilterUsed, setCityFilterUsed] = useState<string | undefined>();
  const [cityFilterUnconfirmed, setCityFilterUnconfirmed] = useState(false);
  const listingParams = options?.listingParams;
  const lat = options?.lat;
  const lng = options?.lng;
  const listingParamsKey = JSON.stringify(listingParams ?? {});
  const coordsKey = `${lat ?? ""}:${lng ?? ""}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCityBrowseFallback(null);

    const fetchList = (cityParam?: string) =>
      publicApi.getPublicRestaurants({
        service_type: serviceType,
        page_size: 100,
        ...listingParams,
        ...(cityParam ? { city: cityParam } : {}),
        ...(lat != null && lng != null ? { lat, lng } : {}),
      });

    const load = async () => {
      try {
        const rawCity = resolveCityFilter(city);
        const knownCities = rawCity ? await getBranchCities() : [];
        const cityFilter = rawCity ? resolveCanonicalCity(rawCity, knownCities) : undefined;

        if (rawCity && !cityFilter) {
          const response = await fetchList();
          const data = response.data ?? [];
          const matched = data.filter((restaurant) => restaurantOffersService(restaurant, serviceType));
          if (!cancelled) {
            setCityFilterUsed(undefined);
            setCityFilterUnconfirmed(true);
            const fallback = buildCityBrowseFallbackState(
              'city_not_in_service_area',
              rawCity,
              matched,
            );
            traceCityFilterFallback(fallback);
            setCityBrowseFallback(fallback);
            setRestaurants(matched);
          }
          return;
        }

        let response = await fetchList(cityFilter);
        let data = response.data ?? [];

        if (cityFilter && data.length === 0) {
          response = await fetchList();
          data = response.data ?? [];
          const matched = data.filter((restaurant) => restaurantOffersService(restaurant, serviceType));
          if (!cancelled) {
            setCityFilterUsed(undefined);
            setCityFilterUnconfirmed(true);
            const fallback = buildCityBrowseFallbackState(
              'no_restaurants_in_city',
              cityFilter,
              matched,
            );
            traceCityFilterFallback(fallback);
            setCityBrowseFallback(fallback);
            setRestaurants(matched);
          }
          return;
        }

        if (!cancelled) {
          setCityFilterUsed(cityFilter);
          setCityFilterUnconfirmed(false);
          setCityBrowseFallback(null);
        }

        const matched = data.filter((restaurant) => restaurantOffersService(restaurant, serviceType));
        if (!cancelled) setRestaurants(matched);
      } catch {
        // Keep the last successful list on transient failures so a broken sort
        // request does not wipe the page (looks like "sort did nothing").
        if (!cancelled) {
          setCityFilterUsed(undefined);
          setCityFilterUnconfirmed(false);
          setCityBrowseFallback(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [serviceType, city, listingParamsKey, coordsKey, lat, lng, setCityBrowseFallback]);

  return { restaurants, loading, cityFilterUsed, cityFilterUnconfirmed };
}
