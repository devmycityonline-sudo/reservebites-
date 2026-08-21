import type { RestaurantCard } from '@/types/customer';

export type CityFilterFallbackReason = 'no_restaurants_in_city' | 'city_not_in_service_area';

export type CityBrowseFallbackState = {
  active: true;
  reason: CityFilterFallbackReason;
  requestedCity: string;
  resultsCityLabel?: string;
};

export function inferResultsCityLabel(
  restaurants: Pick<RestaurantCard, 'branch_city' | 'locality' | 'city'>[],
): string | undefined {
  const counts = new Map<string, number>();
  for (const restaurant of restaurants) {
    const label = (restaurant.branch_city || restaurant.locality || restaurant.city || '').trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  if (counts.size === 0) return undefined;
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function buildCityBrowseFallbackState(
  reason: CityFilterFallbackReason,
  requestedCity: string,
  restaurants: Pick<RestaurantCard, 'branch_city' | 'locality' | 'city'>[],
): CityBrowseFallbackState {
  return {
    active: true,
    reason,
    requestedCity: requestedCity.trim(),
    resultsCityLabel: inferResultsCityLabel(restaurants),
  };
}

/** Keep context reference stable when fallback content is unchanged (avoids effect loops). */
export function mergeCityBrowseFallback(
  previous: CityBrowseFallbackState | null,
  next: CityBrowseFallbackState,
): CityBrowseFallbackState {
  if (
    previous?.active &&
    previous.reason === next.reason &&
    previous.requestedCity === next.requestedCity &&
    previous.resultsCityLabel === next.resultsCityLabel
  ) {
    return previous;
  }
  return next;
}

export type CityFilterFallbackBannerCopy = {
  title: string;
  body: string;
};

export function getCityFilterFallbackBannerCopy(
  fallback: CityBrowseFallbackState,
): CityFilterFallbackBannerCopy {
  const requested = fallback.requestedCity;
  const showing = fallback.resultsCityLabel;

  if (fallback.reason === 'city_not_in_service_area') {
    return {
      title: `${requested} isn't in our service area yet`,
      body: showing
        ? `We're showing restaurants from ${showing} instead. Pick a different location to browse elsewhere.`
        : "We're showing restaurants from all available cities. Pick a location to browse a specific area.",
    };
  }

  return {
    title: `No restaurants in ${requested} right now`,
    body: showing
      ? `Showing results from ${showing} instead. These aren't near ${requested} — update your location if you'd like nearby options.`
      : 'Showing restaurants from all areas. Update your location to browse a specific city.',
  };
}

/** Dev-only trace helper for support/debugging. */
export function traceCityFilterFallback(fallback: CityBrowseFallbackState): void {
  if (!import.meta.env.DEV) return;
  console.debug('[city-browse-fallback]', {
    reason: fallback.reason,
    requestedCity: fallback.requestedCity,
    resultsCityLabel: fallback.resultsCityLabel ?? '(mixed / unknown)',
  });
}
