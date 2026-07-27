import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import { useLocation2 } from "@/components/location/LocationContext";
import PlatformHeroCarousel from "@/components/home/PlatformHeroCarousel";
import ServiceCards from "@/components/home/ServiceCards";
import TrendingRestaurants from "@/components/home/TrendingRestaurants";
import RestaurantCard from "@/components/home/RestaurantCard";
import CategoryMarquee from "@/components/home/CategoryMarquee";
import { publicApi, type MarqueeCategory } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { platformApi, type PlatformOfferPublic } from "@/services/platformService";
import { categoryToSlug } from "@/lib/categorySlug";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import type { MarketplaceOffer } from "@/types/offer";

const PLACEHOLDER_CITIES = new Set(["your city", "your area"]);

const formatPlatformValidUntil = (value: string | null) => {
  if (!value) return "Limited time";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Limited time";
  return `Valid till ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
};

const Index = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
  const [categories, setCategories] = useState<MarqueeCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [discoverRestaurants, setDiscoverRestaurants] = useState<RestaurantCardType[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [cityFilterUnconfirmed, setCityFilterUnconfirmed] = useState(false);
  const [topOffers, setTopOffers] = useState<MarketplaceOffer[]>([]);
  const [topOffersLoading, setTopOffersLoading] = useState(true);
  const [platformOffers, setPlatformOffers] = useState<PlatformOfferPublic[]>([]);
  const [platformOffersLoading, setPlatformOffersLoading] = useState(true);
  const cityFilter = useMemo(() => {
    const trimmed = location?.city?.trim();
    if (!trimmed) return undefined;
    return PLACEHOLDER_CITIES.has(trimmed.toLowerCase()) ? undefined : trimmed;
  }, [location?.city]);

  useEffect(() => {
    let cancelled = false;
    setCategoriesLoading(true);

    const loadCategories = async () => {
      try {
        let data = await publicApi.getHomeMarqueeCategories({ city: cityFilter, limit: 20 });
        // Geocoded locality may not match branch city strings; fallback to global marquee categories.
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

    const loadNearbyRestaurants = async () => {
      try {
        let data = await publicApi.getHomeNearbyRestaurants({ city: cityFilter, limit: 20 });
        let usedFallback = false;
        // Same fallback logic as service listing pages: never show an empty home just due to strict city text mismatch.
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
    let cancelled = false;
    setTopOffersLoading(true);

    const loadTopOffers = async () => {
      try {
        let data = (await offerApi.listMarketplace("delivery", cityFilter)).data;
        if (cityFilter && data.length === 0) {
          data = (await offerApi.listMarketplace("delivery")).data;
        }
        if (!cancelled) setTopOffers(data.slice(0, 8));
      } catch {
        if (!cancelled) setTopOffers([]);
      } finally {
        if (!cancelled) setTopOffersLoading(false);
      }
    };

    void loadTopOffers();
    return () => {
      cancelled = true;
    };
  }, [cityFilter]);

  useEffect(() => {
    platformApi
      .offers()
      .then((res) => setPlatformOffers(res.data.results ?? []))
      .catch(() => setPlatformOffers([]))
      .finally(() => setPlatformOffersLoading(false));
  }, []);

  const handleCategoryClick = (categoryName: string) => {
    navigate(`/category/${categoryToSlug(categoryName)}`);
  };

  const handleTopOfferClick = (deal: MarketplaceOffer) => {
    const branchId = deal.branchId ?? discoverRestaurants.find((r) => r.id === deal.restaurantId)?.branch_id;
    if (!branchId) return;
    navigate(
      getRestaurantDetailPath(deal.restaurantSlug, branchId, {
        mode: "delivery",
        offer: deal.code,
      }),
    );
  };

  return (
    <AppLayout>
      <div className="w-full pb-10">
        <PlatformHeroCarousel />
        <div className="mt-3 md:mt-4">
          <ServiceCards />
        </div>

        {!platformOffersLoading && platformOffers.length > 0 ? (
          <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-8">
            <h2 className="text-xl font-bold text-gray-900">Platform Deals</h2>
            <p className="text-xs text-gray-500 mt-1">Exclusive savings across ReserveBites</p>
            <div className="mt-4 overflow-x-auto scrollbar-hide">
              <div className="flex gap-3 w-max pb-1">
                {platformOffers.map((deal) => (
                  <div
                    key={deal.id}
                    tabIndex={0}
                    className="w-56 shrink-0 rounded-xl p-4 text-white shadow-md transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2 focus-visible:-translate-y-1 focus-visible:shadow-lg"
                    style={{
                      background: "linear-gradient(135deg, #ff7a18 0%, #e8471a 55%, #c73e17 100%)",
                    }}
                  >
                    <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
                      {Number(deal.discount_percent)}% OFF
                    </span>
                    <p className="mt-3 text-base font-bold leading-tight">{deal.title}</p>
                    {deal.description ? (
                      <p className="mt-1 text-xs text-white/85 line-clamp-2">{deal.description}</p>
                    ) : null}
                    <p className="mt-3 text-[11px] text-white/90">
                      {Number(deal.min_order) > 0 ? `Min order ₹${Number(deal.min_order).toFixed(0)}` : "No min order"}
                    </p>
                    <p className="text-[11px] text-white/75">{formatPlatformValidUntil(deal.valid_until)}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : platformOffersLoading ? (
          <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-8">
            <div className="h-6 w-40 rounded bg-muted animate-pulse mb-4" />
            <div className="flex gap-3 overflow-hidden">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-36 w-56 shrink-0 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          </section>
        ) : null}

        <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-8">
          <h2 className="text-xl font-bold text-gray-900">Top Offers Near You</h2>
          <p className="text-xs text-gray-500 mt-1">Restaurant deals for delivery</p>
          {topOffersLoading ? (
            <div className="mt-4 flex gap-3 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 w-40 shrink-0 rounded-lg bg-muted animate-pulse" />
              ))}
            </div>
          ) : topOffers.length > 0 ? (
            <div className="mt-4 overflow-x-auto scrollbar-hide">
              <div className="flex gap-3 w-max pb-1">
                {topOffers.map((deal) => (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => handleTopOfferClick(deal)}
                    className="flex-shrink-0 w-40 bg-white rounded-lg border border-gray-200 overflow-hidden text-left shadow-sm transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2 focus-visible:-translate-y-1 focus-visible:shadow-md"
                  >
                    <img
                      src={deal.imageUrl ? resolveMediaUrl(deal.imageUrl) : getRestaurantCoverImage(null)}
                      alt={deal.restaurantName}
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-2">
                      <p className="text-xs font-semibold text-gray-900 truncate">{deal.restaurantName}</p>
                      <p className="text-[11px] text-gray-500 truncate">{deal.title}</p>
                      <p className="text-sm font-bold text-[#f05a28]">{deal.discountLabel}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No active offers in your area right now.</p>
          )}
        </section>

        <section className="bg-[#FDF8F5] px-0 py-7 mt-8">
          <div className="px-4 md:px-6 lg:px-8 xl:px-10">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">What&apos;s on your mind?</h2>
                <p className="text-xs text-gray-400 mt-1">Tap a category to explore dishes</p>
              </div>
            </div>

            {categoriesLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : categories.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No categories yet. Superadmin can add them from Admin → Categories.
              </p>
            ) : (
              <CategoryMarquee categories={categories} onCategoryClick={handleCategoryClick} />
            )}
          </div>
        </section>

        <div className="px-4 md:px-6 lg:px-8 xl:px-10 mt-6 border-t border-gray-100" />

        <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-6">
          <h2 className="text-xl font-bold text-gray-900">Nearby Restaurants</h2>
          <CityFilterHint show={cityFilterUnconfirmed} className="mt-3" />

          {restaurantsLoading ? (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-56 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : discoverRestaurants.length === 0 ? (
            <div className="mt-8 rounded-2xl border bg-white p-10 text-center">
              <p className="text-muted-foreground">No restaurants available yet.</p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {discoverRestaurants.map((restaurant) => (
                <RestaurantCard
                  key={getRestaurantCardKey(restaurant)}
                  restaurant={restaurant}
                />
              ))}
            </div>
          )}
        </section>

        <TrendingRestaurants restaurants={discoverRestaurants} loading={restaurantsLoading} />
      </div>
    </AppLayout>
  );
};

export default Index;
