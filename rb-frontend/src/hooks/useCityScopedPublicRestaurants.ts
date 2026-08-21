import { useEffect, useMemo, useState } from "react";

import { useLocation2 } from "@/components/location/LocationContext";
import {
  buildCityBrowseFallbackState,
  mergeCityBrowseFallback,
  traceCityFilterFallback,
} from "@/lib/cityFilterFallback";
import {
  filterRestaurantsToBrowseCity,
  resolveListingBrowseCity,
} from "@/lib/cityScopedListing";
import { getBranchCities } from "@/lib/branchCitiesCache";
import { PLACEHOLDER_LOCATION_LABELS, resolveCanonicalCity } from "@/lib/reverseGeocode";
import { publicApi } from "@/services/customerApi";
import type { RestaurantCard, RestaurantListParams } from "@/types/customer";

const EMPTY_LISTING_PARAMS: RestaurantListParams = {};

function resolveCityFilter(city?: string): string | undefined {
  const trimmed = city?.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_LOCATION_LABELS.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

function scopeRestaurantsForFallback(
  restaurants: RestaurantCard[],
  resultsCityLabel: string | undefined,
): RestaurantCard[] {
  if (!resultsCityLabel?.trim()) return restaurants;
  return filterRestaurantsToBrowseCity(restaurants, resultsCityLabel, {
    allowAllCities: false,
  });
}

type UseCityScopedPublicRestaurantsOptions = {
  urlCity?: string | null;
  listingParams?: RestaurantListParams;
};

export function useCityScopedPublicRestaurants({
  urlCity,
  listingParams,
}: UseCityScopedPublicRestaurantsOptions) {
  const { location, setCityBrowseFallback } = useLocation2();
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [scopedCityLabel, setScopedCityLabel] = useState<string | undefined>();
  const [expandedToAllCities, setExpandedToAllCities] = useState(false);

  const stableListingParams = listingParams ?? EMPTY_LISTING_PARAMS;
  const listingParamsKey = JSON.stringify(stableListingParams);
  const locationCityKey = location?.city ?? "";
  const locationAreaKey = location?.area ?? "";

  const requestedBrowseCity = useMemo(
    () => resolveListingBrowseCity(urlCity, location),
    [urlCity, locationCityKey, locationAreaKey],
  );

  const browseCity = scopedCityLabel ?? requestedBrowseCity;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setExpandedToAllCities(false);

    const cityToBrowse = resolveListingBrowseCity(urlCity, location);

    const load = async () => {
      try {
        const rawCity = resolveCityFilter(cityToBrowse);
        const knownCities = rawCity ? await getBranchCities() : [];
        const cityFilter = rawCity ? resolveCanonicalCity(rawCity, knownCities) : undefined;

        const fetchList = (cityParam?: string) =>
          publicApi.getPublicRestaurants({
            page_size: 100,
            ...stableListingParams,
            ...(cityParam ? { city: cityParam } : {}),
          });

        const applyFallback = (
          reason: "city_not_in_service_area" | "no_restaurants_in_city",
          requestedCity: string,
          data: RestaurantCard[],
        ) => {
          const fallback = buildCityBrowseFallbackState(reason, requestedCity, data);
          traceCityFilterFallback(fallback);
          setCityBrowseFallback((previous) => mergeCityBrowseFallback(previous, fallback));
          const scoped = scopeRestaurantsForFallback(data, fallback.resultsCityLabel);
          setRestaurants(scoped);
          setScopedCityLabel(fallback.resultsCityLabel);
          setExpandedToAllCities(!fallback.resultsCityLabel);
        };

        if (rawCity && !cityFilter) {
          const response = await fetchList();
          const data = response.data ?? [];
          if (!cancelled) {
            applyFallback("city_not_in_service_area", rawCity, data);
          }
          return;
        }

        let response = await fetchList(cityFilter);
        let data = response.data ?? [];

        if (cityFilter && data.length === 0) {
          response = await fetchList();
          data = response.data ?? [];
          if (!cancelled) {
            applyFallback("no_restaurants_in_city", cityFilter, data);
          }
          return;
        }

        const scoped = filterRestaurantsToBrowseCity(data, cityFilter, {
          allowAllCities: !cityFilter,
        });

        if (!cancelled) {
          setRestaurants(scoped);
          setScopedCityLabel(cityFilter);
          setExpandedToAllCities(false);
          setCityBrowseFallback(null);
        }
      } catch {
        if (!cancelled) {
          setRestaurants([]);
          setScopedCityLabel(undefined);
          setExpandedToAllCities(false);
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
  }, [urlCity, locationCityKey, locationAreaKey, listingParamsKey, listingParams, setCityBrowseFallback]);

  return {
    restaurants,
    loading,
    browseCity,
    scopedCityLabel,
    expandedToAllCities,
  };
}
