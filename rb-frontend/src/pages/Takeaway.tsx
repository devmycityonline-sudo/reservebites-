import { useMemo, useState } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Loader2, Star, Tag, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { useLocation2 } from "@/components/location/LocationContext";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import {
  buildRestaurantOfferMap,
  buildRestaurantOfferCodeMap,
  restaurantIdsWithOffers,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import { applyBasicRestaurantFilter, type BasicFilterId } from "@/lib/serviceRestaurantFilters";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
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
  const { location } = useLocation2();
  const city = location?.city;
  const { restaurants, loading, cityFilterUnconfirmed } = useServiceRestaurants("takeaway", city);
  const { offers: marketplaceOffers, loading: offersLoading } = useMarketplaceOffers("takeaway", city);
  const [activeFilter, setActiveFilter] = useState<BasicFilterId>("all");

  const offers = useMemo(() => {
    const restaurantIds = new Set(restaurants.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, restaurants]);

  const offerIds = useMemo(() => restaurantIdsWithOffers(offers), [offers]);
  const offerMap = useMemo(() => buildRestaurantOfferMap(offers), [offers]);
  const offerCodeMap = useMemo(() => buildRestaurantOfferCodeMap(offers), [offers]);

  const filteredRestaurants = useMemo(
    () =>
      applyBasicRestaurantFilter(restaurants, activeFilter, {
        restaurantIdsWithOffers: offerIds,
      }),
    [activeFilter, restaurants, offerIds],
  );

  const openRestaurant = (restaurant: RestaurantCardType) => {
    const offerCode = offerCodeMap.get(restaurant.id);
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
      <div className="container max-w-7xl px-4 pb-10">
        <div className="sticky top-16 z-30 bg-background/95 backdrop-blur border-b py-3">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="font-heading text-xl font-bold">Takeaway</h1>
          </div>
        </div>

        <CityFilterHint show={cityFilterUnconfirmed} className="mt-4" />

        <div className="mt-4 rounded-2xl border bg-green-50 px-4 py-3">
          <p className="text-sm font-semibold text-green-700">Skip the queue with scheduled pickup</p>
          <p className="text-xs text-green-600 mt-1">Choose a pickup slot and collect your order fresh and on time.</p>
        </div>

        {!offersLoading && offers.length > 0 ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 mb-2">
            <p className="text-sm font-semibold text-gray-900 mb-3">⚡ Live Offers</p>
            <div className="overflow-x-auto scrollbar-hide">
              <div className="flex gap-3 w-max">
                {offers.slice(0, 12).map((deal) => (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => handleDealClick(deal)}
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
          </motion.div>
        ) : offersLoading ? (
          <div className="mt-6 flex gap-3 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-36 w-40 shrink-0 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : null}

        <div className="sticky top-[122px] z-20 bg-background/95 backdrop-blur border-b mt-4 py-3">
          <div className="overflow-x-auto scrollbar-hide">
            <div className="flex items-center gap-2 w-max">
              {filterChips.map((chip) => {
                const Icon = chip.icon;
                const active = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={[
                      "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap",
                      active
                        ? "text-white border-transparent"
                        : "bg-white border-gray-200 text-gray-600 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                    ].join(" ")}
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

        {loading ? (
          <div className="mt-6 flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredRestaurants.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRestaurants.map((restaurant) => (
              <button
                key={getRestaurantCardKey(restaurant)}
                type="button"
                onClick={() => openRestaurant(restaurant)}
                className="text-left [&_a]:pointer-events-none [&_button]:pointer-events-auto"
              >
                <RestaurantCard restaurant={restaurant} offerLabel={offerMap.get(restaurant.id)} />
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border bg-card p-10 text-center">
            <p className="text-muted-foreground">
              {activeFilter === "offers"
                ? "No restaurants with active offers right now."
                : "No takeaway restaurants available for this filter."}
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default Takeaway;
