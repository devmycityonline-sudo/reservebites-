import { useEffect, useState } from "react";

import { restaurantApi } from "@/services/customerApi";
import type { RestaurantCard } from "@/types/customer";

export function restaurantOffersService(restaurant: RestaurantCard, serviceType: string): boolean {
  if (serviceType === 'takeaway') {
    return restaurant.accepts_takeaway ?? true;
  }
  const types = restaurant.service_types ?? [];
  if (!types.length) return false;
  return types.includes(serviceType);
}

export function useServiceRestaurants(serviceType: string, city?: string) {
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    restaurantApi
      .list({
        service_type: serviceType,
        ...(city ? { city } : {}),
      })
      .then((res) => {
        const matched = res.data.filter((restaurant) => restaurantOffersService(restaurant, serviceType));
        setRestaurants(matched);
      })
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, [serviceType, city]);

  return { restaurants, loading };
}
