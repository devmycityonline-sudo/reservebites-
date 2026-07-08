import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Star, Tag, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocation2 } from "@/components/location/LocationContext";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import {
  buildRestaurantOfferMap,
  buildRestaurantOfferCodeMap,
  restaurantIdsWithOffers,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import { applyBasicRestaurantFilter, sortServiceRestaurants, type BasicFilterId, type SortId } from "@/lib/serviceRestaurantFilters";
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

const formatCountdown = (targetMs: number) => {
  const diff = Math.max(0, targetMs - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { hours, minutes, seconds };
};

const Delivery = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
  const city = location?.city;
  const { restaurants, loading: restaurantsLoading, cityFilterUsed, cityFilterUnconfirmed } =
    useServiceRestaurants("delivery", city);
  const { offers: marketplaceOffers, loading: offersLoading } = useMarketplaceOffers("delivery", city);
  const [activeFilter, setActiveFilter] = useState<BasicFilterId>("all");
  const [sortBy, setSortBy] = useState<SortId>("relevance");
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 });

  const offers = useMemo(() => {
    const restaurantIds = new Set(restaurants.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, restaurants]);

  const offerIds = useMemo(() => restaurantIdsWithOffers(offers), [offers]);
  const offerMap = useMemo(() => buildRestaurantOfferMap(offers), [offers]);
  const offerCodeMap = useMemo(() => buildRestaurantOfferCodeMap(offers), [offers]);

  const nearestOfferEnd = useMemo(() => {
    if (!offers.length) return null;
    return offers.reduce((min, offer) => {
      const end = new Date(offer.endDate).getTime();
      return end < min ? end : min;
    }, Number.POSITIVE_INFINITY);
  }, [offers]);

  useEffect(() => {
    if (!nearestOfferEnd || !Number.isFinite(nearestOfferEnd)) return;
    const tick = () => {
      const next = formatCountdown(nearestOfferEnd);
      setTimeLeft({ hours: next.hours, minutes: next.minutes, seconds: next.seconds });
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [nearestOfferEnd]);

  const openRestaurant = (restaurant: RestaurantCardType) => {
    const offerCode = offerCodeMap.get(restaurant.id);
    navigate(
      getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, {
        mode: "delivery",
        offer: offerCode,
      }),
    );
  };

  const handleDealClick = (deal: MarketplaceOffer) => {
    const branchId = deal.branchId ?? restaurants.find((r) => r.id === deal.restaurantId)?.branch_id;
    if (!branchId) return;
    navigate(
      getRestaurantDetailPath(deal.restaurantSlug, branchId, {
        mode: "delivery",
        offer: deal.code,
      }),
    );
  };

  const filteredRestaurants = useMemo(() => {
    const filtered = applyBasicRestaurantFilter(restaurants, activeFilter, {
      restaurantIdsWithOffers: offerIds,
    });
    return sortServiceRestaurants(filtered, sortBy);
  }, [activeFilter, sortBy, restaurants, offerIds]);

  const loading = restaurantsLoading;

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f8f8f8]">
        <div className="sticky top-16 z-40 bg-white border-b shadow-sm">
          <div className="container max-w-7xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <h1 className="font-heading text-xl font-bold">Delivery</h1>
            </div>
            {location ? (
              <span className="text-xs font-medium text-muted-foreground truncate max-w-[45%]">
                {location.area}, {location.city}
              </span>
            ) : null}
          </div>
        </div>

        <div className="container max-w-7xl px-4 pb-10">
          <CityFilterHint show={cityFilterUnconfirmed} className="mt-4" />
          {!offersLoading && offers.length > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mt-6 mb-6"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="text-sm font-semibold text-gray-900">⚡ Live Offers</span>
                {nearestOfferEnd && Number.isFinite(nearestOfferEnd) ? (
                  <span className="text-xs font-medium text-[#f05a28] bg-[#fff4ee] px-2.5 py-1 rounded-full">
                    Ends in {String(timeLeft.hours).padStart(2, "0")}:{String(timeLeft.minutes).padStart(2, "0")}:{String(timeLeft.seconds).padStart(2, "0")}
                  </span>
                ) : null}
              </div>
              <motion.div className="overflow-x-auto scrollbar-hide">
                <div className="flex gap-3 w-max">
                  {offers.slice(0, 12).map((deal, index) => (
                    <motion.button
                      key={deal.id}
                      type="button"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * index }}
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
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          ) : offersLoading ? (
            <div className="mt-6 mb-6 flex gap-3 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 w-40 shrink-0 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : null}

          <div className="sticky top-[calc(64px+65px)] z-30 bg-white/95 backdrop-blur border-b py-3 -mx-4 px-4">
            <div className="flex items-center justify-between gap-3">
              <div className="overflow-x-auto scrollbar-hide flex-1">
                <div className="flex items-center gap-2 w-max">
                  {filterChips.map((chip) => {
                    const Icon = chip.icon;
                    const active = activeFilter === chip.id;
                    return (
                      <motion.button
                        key={chip.id}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        type="button"
                        onClick={() => setActiveFilter(chip.id)}
                        className={[
                          "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border transition-all whitespace-nowrap",
                          active
                            ? "text-white border-transparent shadow-md"
                            : "bg-white border-gray-200 text-gray-600 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                        ].join(" ")}
                        style={active ? { backgroundColor: "#f05a28" } : undefined}
                      >
                        {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                        {chip.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortId)}>
                <SelectTrigger className="w-[140px] h-9 text-xs">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="relevance">Relevance</SelectItem>
                  <SelectItem value="rating">Top Rated</SelectItem>
                  <SelectItem value="fastest">Fastest</SelectItem>
                  <SelectItem value="costLow">Cost: Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              key={filteredRestaurants.length}
              className="text-xs text-gray-500 mt-2"
            >
              {filteredRestaurants.length} restaurant{filteredRestaurants.length !== 1 ? "s" : ""} found
              {cityFilterUsed ? ` in ${cityFilterUsed}` : ""}
            </motion.p>
          </div>

          {loading ? (
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="h-56 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : (
            <motion.div layout className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <AnimatePresence mode="popLayout">
                {filteredRestaurants.map((restaurant, index) => (
                  <motion.div
                    key={getRestaurantCardKey(restaurant)}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    layout
                    onClick={() => openRestaurant(restaurant)}
                    className="cursor-pointer [&_a]:pointer-events-none [&_button]:pointer-events-auto"
                  >
                    <RestaurantCard
                      restaurant={restaurant}
                      offerLabel={offerMap.get(restaurant.id)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}

          {!loading && filteredRestaurants.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-12 text-center py-8"
            >
              <p className="text-4xl mb-3">😔</p>
              <p className="text-gray-600 font-medium">
                {activeFilter === "offers"
                  ? "No restaurants with active offers right now"
                  : "No restaurants match your filters"}
              </p>
              <Button variant="outline" className="mt-4" onClick={() => setActiveFilter("all")}>
                Clear Filters
              </Button>
            </motion.div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Delivery;
