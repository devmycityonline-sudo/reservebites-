import { useEffect, useState } from "react";

import { getBranchCities } from "@/lib/branchCitiesCache";
import { PLACEHOLDER_LOCATION_LABELS, resolveCanonicalCity } from "@/lib/reverseGeocode";
import { publicApi } from "@/services/customerApi";
import type { MenuItemSearchResult, RestaurantListParams } from "@/types/customer";

function resolveCityFilter(city?: string): string | undefined {
  const trimmed = city?.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_LOCATION_LABELS.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

type UseDeliveryMenuDiscoveryOptions = {
  listingParams?: Partial<RestaurantListParams>;
  limit?: number;
};

export function useDeliveryMenuDiscovery(
  city?: string,
  options?: UseDeliveryMenuDiscoveryOptions,
) {
  const [dishes, setDishes] = useState<MenuItemSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const listingParams = options?.listingParams;
  const limit = options?.limit ?? 24;
  const listingParamsKey = JSON.stringify(listingParams ?? {});

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);

    const fetchDiscover = (cityParam?: string) =>
      publicApi.discoverMenuItems(
        {
          service_type: "delivery",
          limit,
          ...listingParams,
          ...(cityParam ? { city: cityParam } : {}),
        },
        controller.signal,
      );

    const load = async () => {
      try {
        const rawCity = resolveCityFilter(city);
        const knownCities = rawCity ? await getBranchCities() : [];
        const cityFilter = rawCity ? resolveCanonicalCity(rawCity, knownCities) : undefined;

        if (rawCity && !cityFilter) {
          const response = await fetchDiscover();
          if (!cancelled) setDishes(response.results ?? []);
          return;
        }

        let response = await fetchDiscover(cityFilter);
        if (cityFilter && (response.results?.length ?? 0) === 0) {
          response = await fetchDiscover();
        }

        if (!cancelled) setDishes(response.results ?? []);
      } catch (err) {
        if (!cancelled && !isAbortError(err)) setDishes([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [city, limit, listingParamsKey]);

  return { dishes, loading };
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
}
