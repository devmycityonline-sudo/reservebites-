import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Tag } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import { useLocation2 } from "@/components/location/LocationContext";
import PlatformHeroCarousel from "@/components/home/PlatformHeroCarousel";
import ServiceCards from "@/components/home/ServiceCards";
import RestaurantCard, { RestaurantCardSkeleton, RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import CategoryMarquee from "@/components/home/CategoryMarquee";
import HomeScrollRail from "@/components/home/HomeScrollRail";
import { Button } from "@/components/ui/button";
import { publicApi, type MarqueeCategory } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { categoryToSlug } from "@/lib/categorySlug";
import { type CanonicalOrderMode } from "@/lib/orderMode";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { cn } from "@/lib/utils";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import type { MarketplaceOffer } from "@/types/offer";

const PLACEHOLDER_CITIES = new Set(["your city", "your area"]);
/** Home strip preview; full list is on /offers. */
const HOME_TOP_OFFERS_PREVIEW = 8;

const Index = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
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
    setNearbyVisibleCount(nearbyPageSize);

    const loadNearbyRestaurants = async () => {
      try {
        let data = await publicApi.getHomeNearbyRestaurants({ city: cityFilter, limit: 20 });
        let usedFallback = false;
        if (cityFilter && data.length === 0) {
          data = await publicApi.getHomeNearbyRestaurants({ limit: 20 });
          usedFallback = true;
        }
        if (!cancelled) {
          setDiscoverRestaurants(data);
          setCityFilterUnconfirmed(usedFallback);
        }
      } catch {
        if (!cancelled) {
          setDiscoverRestaurants([]);
          setCityFilterUnconfirmed(false);
        }
      } finally {
        if (!cancelled) setRestaurantsLoading(false);
      }
    };

    void loadNearbyRestaurants();
    return () => {
      cancelled = true;
    };
  }, [cityFilter]);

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
        }      } catch {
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
      <div className="w-full pb-rb-8">
        <PlatformHeroCarousel />
        <ServiceCards />

        <section className="mt-rb-6 px-rb-4 md:px-6 lg:px-8 xl:px-10" aria-labelledby="top-offers-heading">
          <div className="flex items-end justify-between gap-rb-3">
            <div>
              <h2 id="top-offers-heading" className="text-xl font-bold text-gray-900">
                Top Offers Near You
              </h2>
              <p className="mt-rb-1 text-xs text-muted-foreground">Restaurant deals near you</p>
            </div>
            {showSeeAllOffers ? (
              <button
                type="button"
                onClick={() => navigate("/offers")}
                className="rb-focus-ring shrink-0 rounded-full border border-brand-orange/30 bg-white px-3 py-1.5 text-sm font-semibold text-brand-deep shadow-sm transition-colors hover:bg-brand-soft hover:underline"
              >
                See all offers
              </button>
            ) : null}
          </div>
          {topOffersLoading ? (
            <div className="mt-rb-4 flex gap-rb-3 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 w-40 shrink-0 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : topOffers.length > 0 ? (
            <HomeScrollRail
              className="mt-rb-4"
              aria-label="Top offers"
            >
              {topOffers.map((deal) => (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => handleTopOfferClick(deal)}
                  className={cn(
                    "group w-40 shrink-0 snap-center overflow-hidden rounded-lg border border-gray-200 bg-white text-left shadow-sm",
                    "home-card-lift hover:shadow-md hover:shadow-brand-orange/15",
                    "rb-focus-ring",
                  )}
                  data-magnetic
                >
                  <div className="h-24 overflow-hidden">
                    <img
                      src={deal.imageUrl ? resolveMediaUrl(deal.imageUrl) : RESTAURANT_IMAGE_FALLBACK}
                      alt=""
                      className="home-img-zoom h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
                      }}
                    />
                  </div>
                  <div className="p-rb-2">
                    <p className="truncate text-xs font-semibold text-gray-900">{deal.restaurantName}</p>
                    <p className="truncate text-[11px] text-gray-500">{deal.title}</p>
                    <p className="home-offer-discount text-sm font-bold text-brand-deep">{deal.discountLabel}</p>
                  </div>
                </button>
              ))}
            </HomeScrollRail>
          ) : (
            <div className="mt-rb-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white px-rb-4 py-rb-8 text-center">
              <div className="mb-rb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-brand-deep">
                <Tag className="h-6 w-6" aria-hidden />
              </div>
              <p className="text-sm font-medium text-gray-800">No active offers in your area</p>
              <p className="mt-rb-1 max-w-sm text-xs text-muted-foreground">
                Explore nearby restaurants — new deals appear as partners go live.
              </p>
              <button
                type="button"
                onClick={() => navigate("/restaurants")}
                className="rb-focus-ring mt-rb-4 rounded-full border border-brand-orange/40 px-rb-4 py-rb-2 text-sm font-semibold text-brand-deep hover:bg-brand-soft"
              >
                See restaurants
              </button>
            </div>
          )}
        </section>

        <section className="mt-rb-6 bg-brand-cream px-0 py-rb-6" aria-labelledby="categories-heading">
          <div className="px-rb-4 md:px-6 lg:px-8 xl:px-10">
            <div className="mb-rb-4 flex items-center justify-between gap-rb-3">
              <div>
                <h2 id="categories-heading" className="text-xl font-bold text-gray-900">
                  What&apos;s on your mind?
                </h2>
                <p className="mt-rb-1 text-xs text-muted-foreground">Tap a category to explore dishes</p>
              </div>
            </div>

            {categoriesLoading ? (
              <div className="flex gap-rb-4 overflow-hidden py-rb-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex w-[5.5rem] shrink-0 flex-col items-center gap-rb-2">
                    <div className="h-[72px] w-[72px] animate-pulse rounded-full bg-muted" />
                    <div className="h-3 w-14 animate-pulse rounded bg-muted" />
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
        </section>

        <div className="mt-rb-5 border-t border-gray-100 px-rb-4 md:px-6 lg:px-8 xl:px-10" />

        <section className="mt-rb-5 px-rb-4 md:px-6 lg:px-8 xl:px-10" aria-labelledby="nearby-heading">
          <div className="flex items-center justify-between gap-rb-3">
            <h2 id="nearby-heading" className="text-xl font-bold text-gray-900">
              Nearby Restaurants
            </h2>
            <button
              type="button"
              onClick={() => navigate("/restaurants")}
              className="rb-focus-ring text-sm font-medium text-primary hover:underline"
            >
              See all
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
        </section>
      </div>
    </AppLayout>
  );
};

export default Index;
