import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { useLocation2 } from "@/components/location/LocationContext";
import PlatformHeroCarousel from "@/components/home/PlatformHeroCarousel";
import ServiceCards from "@/components/home/ServiceCards";
import TrendingRestaurants from "@/components/home/TrendingRestaurants";
import RestaurantCard from "@/components/home/RestaurantCard";
import { publicApi, type MarqueeCategory } from "@/services/customerApi";
import { offerApi } from "@/services/offerService";
import { platformApi, type PlatformOfferPublic } from "@/services/platformService";
import { buildRestaurantOfferMap } from "@/hooks/useMarketplaceOffers";
import { categoryToSlug } from "@/lib/categorySlug";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import type { MarketplaceOffer } from "@/types/offer";

const CATEGORY_PLACEHOLDER =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";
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

    const loadNearbyRestaurants = async () => {
      try {
        let data = await publicApi.getHomeNearbyRestaurants({ city: cityFilter, limit: 20 });
        // Same fallback logic as service listing pages: never show an empty home just due to strict city text mismatch.
        if (cityFilter && data.length === 0) {
          data = await publicApi.getHomeNearbyRestaurants({ limit: 20 });
        }
        if (!cancelled) setDiscoverRestaurants(data);
      } catch {
        if (!cancelled) setDiscoverRestaurants([]);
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
    offerApi
      .listMarketplace("delivery")
      .then((res) => setTopOffers(res.data.slice(0, 8)))
      .catch(() => setTopOffers([]))
      .finally(() => setTopOffersLoading(false));
  }, []);

  useEffect(() => {
    platformApi
      .offers()
      .then((res) => setPlatformOffers(res.data.results ?? []))
      .catch(() => setPlatformOffers([]))
      .finally(() => setPlatformOffersLoading(false));
  }, []);

  const offerMap = useMemo(() => buildRestaurantOfferMap(topOffers), [topOffers]);

  const infiniteCategories = useMemo(() => {
    if (!categories.length) return [];
    return [...categories, ...categories, ...categories];
  }, [categories]);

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
        <div className="mt-5">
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
                    className="w-56 shrink-0 rounded-xl p-4 text-white shadow-md"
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
                    className="flex-shrink-0 w-40 bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-md transition-shadow text-left"
                  >
                    <img
                      src={deal.imageUrl || getRestaurantCoverImage(null)}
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
              <div className="overflow-x-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)]">
                <div className="category-track">
                  {infiniteCategories.map((category, index) => (
                    <button
                      key={`${category.id}-${index}`}
                      type="button"
                      onClick={() => handleCategoryClick(category.name)}
                      className="group flex w-[80px] shrink-0 flex-col items-center gap-2 transition-all duration-200 hover:-translate-y-0.5"
                    >
                      <div
                        className="h-[70px] w-[70px] rounded-full overflow-hidden transition-all duration-[300ms] group-hover:shadow-[0_8px_24px_rgba(232,71,26,0.35)]"
                        style={{ boxShadow: "0 4px 14px rgba(0,0,0,0.10)" }}
                      >
                        <img
                          src={category.image || CATEGORY_PLACEHOLDER}
                          alt={category.name}
                          loading="lazy"
                          className="h-full w-full rounded-full object-cover transition-transform duration-[300ms] ease-out group-hover:scale-[1.12]"
                        />
                      </div>
                      <div className="text-center text-[11px] font-medium text-gray-600 transition-colors duration-200 group-hover:text-[#E8471A]">
                        {category.name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <style>{`
          @keyframes ticker {
            0% { transform: translateX(0); }
            100% { transform: translateX(-33.333%); }
          }

          .category-track {
            display: flex;
            gap: 24px;
            animation: ticker 45s linear infinite;
            width: max-content;
          }

          .category-track:hover {
            animation-play-state: paused;
          }
        `}</style>

        <div className="px-4 md:px-6 lg:px-8 xl:px-10 mt-6 border-t border-gray-100" />

        <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-6">
          <h2 className="text-xl font-bold text-gray-900">Nearby Restaurants</h2>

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
                  offerLabel={offerMap.get(restaurant.id)}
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
