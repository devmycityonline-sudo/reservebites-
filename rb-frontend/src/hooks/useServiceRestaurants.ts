import { useEffect, useState } from "react";

import { publicApi } from "@/services/customerApi";
import type { RestaurantCard } from "@/types/customer";

const PLACEHOLDER_CITIES = new Set(["your city", "your area"]);

function resolveCityFilter(city?: string): string | undefined {
  const trimmed = city?.trim();
  if (!trimmed) return undefined;
  if (PLACEHOLDER_CITIES.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

export function restaurantOffersService(restaurant: RestaurantCard, serviceType: string): boolean {
  if (serviceType === "takeaway") {
    return restaurant.accepts_takeaway ?? true;
  }
  const types = (restaurant.service_types ?? []).map((t) => t.toLowerCase());
  if (!types.length) return false;
  const normalized = serviceType.toLowerCase().replace("-", "_");
  return types.includes(normalized);
}

export function useServiceRestaurants(serviceType: string, city?: string) {
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [cityFilterUsed, setCityFilterUsed] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const cityFilter = resolveCityFilter(city);

    const fetchList = (cityParam?: string) =>
      publicApi.getPublicRestaurants({
        service_type: serviceType,
        page_size: 100,
        ...(cityParam ? { city: cityParam } : {}),
      });

    const load = async () => {
      try {
        let response = await fetchList(cityFilter);
        let data = response.data ?? [];

        // Geocoded city often won't match branch cities — show all delivery options instead of none.
        if (cityFilter && data.length === 0) {
          response = await fetchList();
          data = response.data ?? [];
          if (!cancelled) setCityFilterUsed(undefined);
        } else if (!cancelled) {
          setCityFilterUsed(cityFilter);
        }

        const matched = data.filter((restaurant) => restaurantOffersService(restaurant, serviceType));
        if (!cancelled) setRestaurants(matched);
      } catch {
        if (!cancelled) {
          setRestaurants([]);
          setCityFilterUsed(undefined);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [serviceType, city]);

  return { restaurants, loading, cityFilterUsed };
}
