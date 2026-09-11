import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Flame } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import { LocationConfirmBanner } from "@/components/location/LocationConfirmBanner";
import { useLocation2 } from "@/components/location/LocationContext";
import PlatformHeroCarousel from "@/components/home/PlatformHeroCarousel";
import ServiceCards from "@/components/home/ServiceCards";
import HomeOffersAutoGrid from "@/components/home/HomeOffersAutoGrid";
import RestaurantCard, { RestaurantCardSkeleton, RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import CategoryMarquee from "@/components/home/CategoryMarquee";
import { Button } from "@/components/ui/button";
import { publicApi, type MarqueeCategory } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { categoryToSlug } from "@/lib/categorySlug";
import { type CanonicalOrderMode } from "@/lib/orderMode";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { hasUsableGeoCoords } from "@/lib/locationCoords";
import {
  buildCityBrowseFallbackState,
  traceCityFilterFallback,
} from "@/lib/cityFilterFallback";
import { getBranchCities } from "@/lib/branchCitiesCache";
import { resolveCanonicalCity } from "@/lib/reverseGeocode";
import { cn } from "@/lib/utils";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import type { MarketplaceOffer } from "@/types/offer";

const PLACEHOLDER_CITIES = new Set(["your city", "your area"]);
/** Two offers show in a scrolling 2-col grid; full list is on /offers. */
const HOME_TOP_OFFERS_PREVIEW = 8;

const Index = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { location, setCityBrowseFallback } = useLocation2();
  const nearbyPageSize = useRestaurantGridPageSize(2);
  const [categories, setCategories] = useState<MarqueeCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [discoverRestaurants, setDiscoverRestaurants] = useState<RestaurantCardType[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [nearbyVisibleCount, setNearbyVisibleCount] = useState(nearbyPageSize);
  const [cityFilterUnconfirmed, setCityFilterUnconfirmed] = useState(false);
  const [topOffers, setTopOffers] = useState<MarketplaceOffer[]>([]);
  const [topOffersLoading, setTopOffersLoading] = useState(true);
  const [topOffersTotal, setTopOffersTotal] = useState(0);
  const cityFilter = useMemo(() => {
    const trimmed = location?.city?.trim();
    if (!trimmed) return undefined;
    return PLACEHOLDER_CITIES.has(trimmed.toLowerCase()) ? undefined : trimmed;
  }, [location?.city]);

  const showSeeAllOffers = !topOffersLoading && topOffersTotal > 0;

  useEffect(() => {
    let cancelled = false;
    setCategoriesLoading(true);

    const loadCategories = async () => {
      try {
        let data = await publicApi.getHomeMarqueeCategories({ city: cityFilter, limit: 20 });
        if (cityFilter && data.length === 0) {
          data = await publicApi.getHomeMarqueeCategories({ limit: 20 });
        }
        if (!cancelled) setCategories(data);
      } catch {
        if (!cancelled) setCategories([]);
      } finally {
        if (!cancelled) setCategoriesLoading(false);
      }
    };

    void loadCategories();
    return () => {
      cancelled = true;
    };
  }, [cityFilter]);

  useEffect(() => {
    let cancelled = false;
    setRestaurantsLoading(true);
    setCityFilterUnconfirmed(false);
    setCityBrowseFallback(null);
    setNearbyVisibleCount(nearbyPageSize);

    const loadNearbyRestaurants = async () => {
      try {
        const coords = hasUsableGeoCoords(location)
          ? { lat: location!.lat, lng: location!.lng }
          : {};
        const rawCity = cityFilter;
        const knownCities = rawCity ? await getBranchCities() : [];
        const canonicalCity = rawCity ? resolveCanonicalCity(rawCity, knownCities) : undefined;

        if (rawCity && !canonicalCity) {
          const data = await publicApi.getHomeNearbyRestaurants({ limit: 20, ...coords });
          if (!cancelled) {
            setDiscoverRestaurants(data);
            setCityFilterUnconfirmed(true);
            const fallback = buildCityBrowseFallbackState(
              "city_not_in_service_area",
              rawCity,
              data,
            );
            traceCityFilterFallback(fallback);
            setCityBrowseFallback(fallback);
          }
          return;
        }

        let data = await publicApi.getHomeNearbyRestaurants({
          city: canonicalCity,
          limit: 20,
          ...coords,
        });
        let usedFallback = false;
        if (canonicalCity && data.length === 0) {
          data = await publicApi.getHomeNearbyRestaurants({ limit: 20, ...coords });
          usedFallback = true;
        }
        if (!cancelled) {
          setDiscoverRestaurants(data);
          setCityFilterUnconfirmed(usedFallback);
          if (usedFallback && canonicalCity) {
            const fallback = buildCityBrowseFallbackState(
              "no_restaurants_in_city",
              canonicalCity,
              data,
            );
            traceCityFilterFallback(fallback);
            setCityBrowseFallback(fallback);
          } else {
            setCityBrowseFallback(null);
          }
        }
      } catch {
        if (!cancelled) {
          setDiscoverRestaurants([]);
          setCityFilterUnconfirmed(false);
          setCityBrowseFallback(null);
        }
      } finally {
        if (!cancelled) setRestaurantsLoading(false);
      }
    };

    void loadNearbyRestaurants();
    return () => {
      cancelled = true;
    };
  }, [cityFilter, location?.lat, location?.lng, nearbyPageSize, setCityBrowseFallback]);

  useEffect(() => {
    setNearbyVisibleCount(nearbyPageSize);
  }, [nearbyPageSize]);

  useEffect(() => {
    let cancelled = false;
    setTopOffersLoading(true);

    const loadTopOffers = async () => {
      try {
        let data = (await offerApi.listMarketplace("delivery", cityFilter)).data;
        if (cityFilter && data.length === 0) {
          data = (await offerApi.listMarketplace("delivery")).data;
        }
        if (!cancelled) {
          const list = Array.isArray(data) ? data : [];
          setTopOffersTotal(list.length);
          setTopOffers(list.slice(0, HOME_TOP_OFFERS_PREVIEW));
        }
      } catch {
        if (!cancelled) {
          setTopOffers([]);
          setTopOffersTotal(0);
        }
      } finally {
        if (!cancelled) setTopOffersLoading(false);
      }
    };

    void loadTopOffers();
    return () => {
      cancelled = true;
    };
  }, [cityFilter]);

  const handleCategoryClick = (categoryName: string) => {
    navigate(`/category/${categoryToSlug(categoryName)}`);
  };

  /** Never no-op: use deal.branchId, nearby match, or restaurant detail (primary branch resolve). */
  const handleTopOfferClick = (deal: MarketplaceOffer) => {
    const branchId =
      deal.branchId ?? discoverRestaurants.find((r) => r.id === deal.restaurantId)?.branch_id ?? null;

    if (branchId) {
      navigate(
        getRestaurantDetailPath(deal.restaurantSlug, branchId, {
          mode: "delivery" satisfies CanonicalOrderMode,
          offer: deal.code,
        }),
      );
      return;
    }

    const params = new URLSearchParams();
    params.set("mode", "delivery");
    if (deal.code) params.set("offer", deal.code);
    navigate(`/restaurant/${deal.restaurantSlug}?${params.toString()}`);
  };

  return (
    <AppLayout>
      <div className="w-full bg-white pb-rb-8">
        <PlatformHeroCarousel />

        <div className="px-rb-4 pt-rb-4 md:px-6 lg:px-8 xl:px-10">
          <LocationConfirmBanner />
        </div>

        <ServiceCards />

        <motion.section
          className="mt-rb-5 bg-white px-0"
          aria-labelledby="categories-heading"
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="px-rb-4 md:px-6 lg:px-8 xl:px-10">
            <div className="mb-rb-3 flex items-center justify-between gap-rb-3">
              <div>
                <h2 id="categories-heading" className="font-heading text-xl font-bold text-gray-900 md:text-2xl">
                  What&apos;s on your mind?
                </h2>
                <p className="mt-rb-1 text-xs text-muted-foreground">Scrolls automatically — hover to pause</p>
              </div>
            </div>

            {categoriesLoading ? (
              <div className="flex gap-rb-4 overflow-hidden py-rb-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex w-[3.5rem] shrink-0 flex-col items-center gap-1 sm:w-[5.25rem] sm:gap-rb-2">
                    <div className="h-11 w-11 animate-pulse rounded-full bg-muted sm:h-[68px] sm:w-[68px]" />
                    <div className="h-3 w-10 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : categories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-rb-4 py-rb-8 text-center">
                <p className="text-sm font-medium text-gray-800">Categories coming soon</p>
                <p className="mt-rb-1 text-xs text-muted-foreground">
                  We&apos;re stocking cuisine picks for your area. Browse restaurants meanwhile.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/restaurants")}
                  className="rb-focus-ring mt-rb-4 rounded-full bg-brand-orange px-rb-4 py-rb-2 text-sm font-semibold text-white hover:bg-brand-deep"
                >
                  Browse restaurants
                </button>
              </div>
            ) : (
              <CategoryMarquee categories={categories} onCategoryClick={handleCategoryClick} />
            )}
          </div>
        </motion.section>

        {!topOffersLoading && topOffers.length > 0 ? (
          <motion.section
            className="mt-rb-6 px-rb-4 md:px-6 lg:px-8 xl:px-10"
            aria-labelledby="top-offers-heading"
            initial={reduceMotion ? false : { opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-rb-4 flex flex-wrap items-center justify-between gap-rb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-orange to-brand-deep text-white shadow-md shadow-brand-orange/30">
                  <Flame className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 id="top-offers-heading" className="font-heading text-lg font-bold tracking-tight text-slate-900 md:text-xl">
                    Live Offers
                  </h2>
                  <p className="text-[11px] text-slate-500">Grab deals before they expire</p>
                </div>
              </div>
              {showSeeAllOffers ? (
                <button
                  type="button"
                  onClick={() => navigate("/offers")}
                  className="rb-focus-ring shrink-0 rounded-full border border-brand-orange/30 bg-white px-3 py-1.5 text-sm font-semibold text-brand-deep shadow-sm transition-all duration-200 hover:bg-brand-soft hover:shadow-md"
                >
                  See all
                </button>
              ) : null}
            </div>
            <HomeOffersAutoGrid offers={topOffers.slice(0, 12)} onOfferClick={handleTopOfferClick} />
          </motion.section>
        ) : null}

        <div className="mt-rb-5 border-t border-gray-100 px-rb-4 md:px-6 lg:px-8 xl:px-10" />

        <motion.section
          className="mt-rb-5 px-rb-4 md:px-6 lg:px-8 xl:px-10"
          aria-labelledby="nearby-heading"
          initial={reduceMotion ? false : { opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-center justify-between gap-rb-3">
            <div>
              <h2 id="nearby-heading" className="font-heading text-xl font-bold text-gray-900">
                Popular near you
              </h2>
              <p className="mt-rb-1 text-xs text-muted-foreground">Top restaurants in your area</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/restaurants")}
              className="rb-focus-ring text-sm font-medium text-primary hover:underline"
            >
              View all
            </button>
          </div>
          <CityFilterHint show={cityFilterUnconfirmed} className="mt-rb-3" />

          {restaurantsLoading ? (
            <div className={cn("mt-rb-4", RESTAURANT_CARD_GRID_CLASS)}>
              {Array.from({ length: nearbyPageSize }).map((_, i) => (
                <RestaurantCardSkeleton key={i} />
              ))}
            </div>
          ) : discoverRestaurants.length === 0 ? (
            <div className="mt-rb-6 rounded-2xl border bg-white p-rb-8 text-center">
              <p className="text-sm font-medium text-gray-800">No restaurants nearby yet</p>
              <p className="mt-rb-1 text-xs text-muted-foreground">
                Try another area from the location picker, or browse the full list.
              </p>
              <button
                type="button"
                onClick={() => navigate("/restaurants")}
                className="rb-focus-ring mt-rb-4 rounded-full bg-brand-orange px-rb-4 py-rb-2 text-sm font-semibold text-white hover:bg-brand-deep"
              >
                Browse all restaurants
              </button>
            </div>
          ) : (
            <>
              <div className={cn("mt-rb-4", RESTAURANT_CARD_GRID_CLASS)}>
                {discoverRestaurants.slice(0, nearbyVisibleCount).map((restaurant) => (
                  <RestaurantCard key={getRestaurantCardKey(restaurant)} restaurant={restaurant} />
                ))}
              </div>
              {nearbyVisibleCount < discoverRestaurants.length ? (
                <div className="mt-rb-6 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setNearbyVisibleCount((prev) =>
                        Math.min(prev + nearbyPageSize, discoverRestaurants.length),
                      )
                    }
                    className="rounded-full border-brand-orange/40 px-6 text-brand-deep hover:bg-brand-soft"
                  >
                    View more
                    <ChevronDown className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </motion.section>
      </div>
    </AppLayout>
  );
};

export default Index;
