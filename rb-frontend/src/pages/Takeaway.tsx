import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, Clock, Flame, Leaf, Loader2, Star, Tag, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { useLocation2 } from "@/components/location/LocationContext";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import {
  buildBranchOfferCodeMap,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import { applyBasicRestaurantFilter, type BasicFilterId } from "@/lib/serviceRestaurantFilters";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { cn } from "@/lib/utils";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import type { MarketplaceOffer } from "@/types/offer";

const filterChips: Array<{ id: BasicFilterId; label: string; icon?: React.ComponentType<{ className?: string }> }> = [
  { id: "all", label: "All" },
  { id: "rating", label: "Rating 4+", icon: Star },
  { id: "veg", label: "Pure Veg", icon: Leaf },
  { id: "fast", label: "Fast Delivery", icon: Zap },
  { id: "budget", label: "Under ₹200", icon: Tag },
  { id: "open", label: "Open Now", icon: Clock },
  { id: "offers", label: "Offers", icon: Flame },
];

const Takeaway = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { location } = useLocation2();
  const city = location?.city;
  const { restaurants, loading, cityFilterUnconfirmed } = useServiceRestaurants("takeaway", city);
  const { offers: marketplaceOffers, loading: offersLoading } = useMarketplaceOffers("takeaway", city);
  const [activeFilter, setActiveFilter] = useState<BasicFilterId>("all");
  const restaurantGridPageSize = useRestaurantGridPageSize(2);
  const [restaurantVisibleCount, setRestaurantVisibleCount] = useState(restaurantGridPageSize);

  const offers = useMemo(() => {
    const restaurantIds = new Set(restaurants.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, restaurants]);

  const offerCodeMap = useMemo(() => buildBranchOfferCodeMap(offers), [offers]);

  const filteredRestaurants = useMemo(
    () => applyBasicRestaurantFilter(restaurants, activeFilter),
    [activeFilter, restaurants],
  );

  useEffect(() => {
    setRestaurantVisibleCount(restaurantGridPageSize);
  }, [activeFilter, restaurants, restaurantGridPageSize]);

  const visibleRestaurants = filteredRestaurants.slice(0, restaurantVisibleCount);
  const hasMoreRestaurants = restaurantVisibleCount < filteredRestaurants.length;

  const openRestaurant = (restaurant: RestaurantCardType) => {
    const offerCode = offerCodeMap.get(restaurant.branch_id);
    navigate(
      getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, {
        mode: "takeaway",
        offer: offerCode,
      }),
    );
  };

  const handleDealClick = (deal: MarketplaceOffer) => {
    const branchId = deal.branchId ?? restaurants.find((r) => r.id === deal.restaurantId)?.branch_id;
    if (!branchId) return;
    navigate(
      getRestaurantDetailPath(deal.restaurantSlug, branchId, {
        mode: "takeaway",
        offer: deal.code,
      }),
    );
  };

  return (
    <AppLayout>
      <div className="min-h-screen w-full bg-[#f8f8f8] pb-10">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 md:px-6 lg:px-8 xl:px-10">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => navigate(-1)}
              className="focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="font-heading text-xl font-bold">Takeaway</h1>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8 xl:px-10">
          <CityFilterHint show={cityFilterUnconfirmed} className="mt-4" />

          <div className="mt-3 rounded-2xl border border-emerald-100 bg-emerald-50/90 px-4 py-3.5 shadow-sm md:mt-4">
            <p className="text-sm font-semibold text-emerald-800">Skip the queue with scheduled pickup</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-700/90">
              Choose a pickup slot and collect your order fresh and on time.
            </p>
          </div>

          {!offersLoading && offers.length > 0 ? (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="mb-2 mt-5"
            >
              <p className="mb-3 text-sm font-semibold text-gray-900">⚡ Live Offers</p>
              <div className="overflow-x-auto scrollbar-hide">
                <div className="flex w-max gap-3 pb-1">
                  {offers.slice(0, 12).map((deal) => (
                    <button
                      key={deal.id}
                      type="button"
                      onClick={() => handleDealClick(deal)}
                      className={cn(
                        "w-40 flex-shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm",
                        "transition-[transform,box-shadow] duration-200 ease-out",
                        "hover:-translate-y-1 hover:shadow-md",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                        "focus-visible:-translate-y-1 focus-visible:shadow-md",
                      )}
                    >
                      <img
                        src={resolveMediaUrl(deal.imageUrl) || getRestaurantCoverImage(null)}
                        alt={deal.restaurantName}
                        className="h-24 w-full object-cover"
                      />
                      <div className="p-2.5">
                        <p className="truncate text-xs font-semibold text-gray-900">{deal.restaurantName}</p>
                        <p className="truncate text-[11px] text-gray-500">{deal.title}</p>
                        <p className="mt-0.5 text-sm font-bold text-[#f05a28]">{deal.discountLabel}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : offersLoading ? (
            <div className="mt-5 flex gap-3 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 w-40 shrink-0 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : null}
        </div>

        <div className="sticky top-[122px] z-30 mt-3 border-b border-gray-100 bg-background/95 py-3 backdrop-blur md:mt-4 md:top-[57px]">
          <div className="mx-auto max-w-7xl overflow-x-auto px-4 scrollbar-hide md:px-6 lg:px-8 xl:px-10">
            <div className="flex w-max items-center gap-2">
              {filterChips.map((chip) => {
                const Icon = chip.icon;
                const active = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={cn(
                      "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-medium transition-colors duration-200",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                      active
                        ? "border-transparent text-white shadow-sm"
                        : "border-gray-200 bg-white text-gray-600 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                    )}
                    style={active ? { backgroundColor: "#f05a28" } : undefined}
                  >
                    {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8 xl:px-10">
          {loading ? (
            <div className="mt-6 flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : filteredRestaurants.length > 0 ? (
            <>
              <div className={cn("mt-5 md:mt-6", RESTAURANT_CARD_GRID_CLASS)}>
                {visibleRestaurants.map((restaurant) => (
                  <button
                    key={getRestaurantCardKey(restaurant)}
                    type="button"
                    onClick={() => openRestaurant(restaurant)}
                    className={cn(
                      "text-left transition-[transform,box-shadow] duration-200 ease-out",
                      "hover:-translate-y-1",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                      "focus-visible:-translate-y-1",
                      "[&_a]:pointer-events-none [&_button]:pointer-events-auto",
                    )}
                  >
                    <RestaurantCard restaurant={restaurant} />
                  </button>
                ))}
              </div>
              {hasMoreRestaurants ? (
                <div className="mt-8 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setRestaurantVisibleCount((prev) =>
                        Math.min(prev + restaurantGridPageSize, filteredRestaurants.length),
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
          ) : (
            <div className="mt-8 rounded-2xl border bg-white p-10 text-center shadow-sm">
              <p className="text-muted-foreground">
                {activeFilter === "offers"
                  ? "No restaurants with active offers right now."
                  : "No takeaway restaurants available for this filter."}
              </p>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Takeaway;
