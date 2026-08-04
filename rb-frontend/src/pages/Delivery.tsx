import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Star, Tag, Truck, UtensilsCrossed, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { DeliveryDishCarousel } from "@/components/delivery/DeliveryDishCarousel";
import CartSwitchRestaurantDialog from "@/components/cart/CartSwitchRestaurantDialog";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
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
import { useDeliveryMenuDiscovery } from "@/hooks/useDeliveryMenuDiscovery";
import { useDishSearchCart } from "@/hooks/useDishSearchCart";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import {
  buildBranchOfferCodeMap,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import {
  DELIVERY_SORT_OPTIONS,
  getRestaurantCuisines,
  hasActiveDiscoveryFilters,
  listingFiltersToApiParams,
  type BasicFilterId,
  type SortId,
} from "@/lib/serviceRestaurantFilters";
import { getRestaurantCardKey, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { resolveMediaUrl } from "@/lib/mediaUrl";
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
  { id: "free_delivery", label: "Free delivery", icon: Truck },
  { id: "non_veg", label: "Non-Veg only", icon: UtensilsCrossed },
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
  const [activeFilters, setActiveFilters] = useState<Set<BasicFilterId>>(new Set());
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortId>("relevance");
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [cuisineOptions, setCuisineOptions] = useState<string[]>([]);

  const filterKey = useMemo(() => [...activeFilters].sort().join(","), [activeFilters]);
  const cuisineKey = useMemo(() => [...selectedCuisines].sort().join(","), [selectedCuisines]);
  const listingParams = useMemo(
    () => listingFiltersToApiParams(activeFilters, sortBy, selectedCuisines),
    [filterKey, cuisineKey, sortBy],
  );
  // Dish carousel follows filters/cuisine only — not the restaurant sort dropdown.
  const dishListingParams = useMemo(() => {
    const { sort: _sort, ...rest } = listingParams;
    return rest;
  }, [listingParams]);
  const coords = useMemo(
    () =>
      location?.lat != null && location?.lng != null
        ? { lat: location.lat, lng: location.lng }
        : undefined,
    [location?.lat, location?.lng],
  );

  const { restaurants: baselineRestaurants } = useServiceRestaurants("delivery", city, { ...coords });
  const { restaurants, loading: restaurantsLoading, cityFilterUsed, cityFilterUnconfirmed } =
    useServiceRestaurants("delivery", city, { listingParams, ...coords });
  const { dishes, loading: dishesLoading } = useDeliveryMenuDiscovery(city, { listingParams: dishListingParams });
  const restaurantsListKey = useMemo(
    () => `${sortBy}|${restaurants.map((r) => getRestaurantCardKey(r)).join(",")}`,
    [sortBy, restaurants],
  );
  const dishesListKey = useMemo(
    () => `${filterKey}|${cuisineKey}|${dishes.map((dish) => `${dish.branch_id}-${dish.id}`).join(",")}`,
    [filterKey, cuisineKey, dishes],
  );
  const {
    getQuantity,
    addDish,
    increaseDish,
    decreaseDish,
    actionLoadingId,
    customizeItem,
    customizeOpen,
    setCustomizeOpen,
    confirmCustomize,
    customizeBranchId,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
    serviceType,
  } = useDishSearchCart();

  useEffect(() => {
    if (baselineRestaurants.length > 0) {
      setCuisineOptions(getRestaurantCuisines(baselineRestaurants));
    }
  }, [baselineRestaurants]);
  const { offers: marketplaceOffers, loading: offersLoading } = useMarketplaceOffers("delivery", city);

  const offers = useMemo(() => {
    const restaurantIds = new Set(restaurants.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, restaurants]);

  const offerCodeMap = useMemo(() => buildBranchOfferCodeMap(offers), [offers]);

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
    const offerCode = offerCodeMap.get(restaurant.branch_id);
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

  const toggleFilter = (chipId: BasicFilterId) => {
    if (chipId === "all") {
      setActiveFilters(new Set());
      setSelectedCuisines([]);
      return;
    }
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(chipId)) {
        next.delete(chipId);
      } else {
        next.add(chipId);
        if (chipId === "veg") next.delete("non_veg");
        else if (chipId === "non_veg") next.delete("veg");
      }
      return next;
    });
  };

  const toggleCuisine = (cuisine: string) => {
    setSelectedCuisines((prev) =>
      prev.includes(cuisine) ? prev.filter((value) => value !== cuisine) : [...prev, cuisine],
    );
  };

  const filteredRestaurants = restaurants;
  const filtersActive = hasActiveDiscoveryFilters(activeFilters, selectedCuisines);
  const dishesHeading = filtersActive ? "Dishes" : "What people are ordering";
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
                        src={resolveMediaUrl(deal.imageUrl) || getRestaurantCoverImage(null)}
                        alt={deal.restaurantName}
                        className="w-full h-24 object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = getRestaurantCoverImage(null);
                        }}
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
                    const active = chip.id === "all"
                      ? activeFilters.size === 0 && selectedCuisines.length === 0
                      : activeFilters.has(chip.id);
                    return (
                      <motion.button
                        key={chip.id}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        type="button"
                        onClick={() => toggleFilter(chip.id)}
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
                <SelectTrigger className="w-[170px] h-9 text-xs shrink-0">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  {DELIVERY_SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {cuisineOptions.length > 0 ? (
              <div className="mt-3 overflow-x-auto scrollbar-hide">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Cuisine</p>
                <div className="flex w-max gap-2 pb-1">
                  {cuisineOptions.map((cuisine) => {
                    const active = selectedCuisines.includes(cuisine);
                    return (
                      <motion.button
                        key={cuisine}
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => toggleCuisine(cuisine)}
                        className={[
                          "rounded-full px-3 py-1.5 text-xs font-medium border transition-all whitespace-nowrap",
                          active
                            ? "text-white border-transparent shadow-md"
                            : "bg-white border-gray-200 text-gray-600 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                        ].join(" ")}
                        style={active ? { backgroundColor: "#f05a28" } : undefined}
                      >
                        {cuisine}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ) : null}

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

          {(dishesLoading || dishes.length > 0 || filtersActive) ? (
          <section className="mt-6">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">{dishesHeading}</h2>
            {dishesLoading ? (
              <DeliveryDishCarousel
                dishes={[]}
                listKey="loading"
                loading
                getQuantity={() => 0}
                actionLoadingId={null}
                onAdd={() => undefined}
                onIncrease={() => undefined}
                onDecrease={() => undefined}
              />
            ) : dishes.length > 0 ? (
              <DeliveryDishCarousel
                dishes={dishes}
                listKey={dishesListKey}
                getQuantity={getQuantity}
                actionLoadingId={actionLoadingId}
                onAdd={addDish}
                onIncrease={increaseDish}
                onDecrease={decreaseDish}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No dishes match your filters right now.</p>
            )}
          </section>
          ) : null}

          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Restaurants</h2>
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="h-56 rounded-xl bg-muted animate-pulse" />
                ))}
              </div>
            ) : (
              <motion.div
                key={restaurantsListKey}
                layout
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <AnimatePresence mode="popLayout">
                  {filteredRestaurants.map((restaurant, index) => (
                    <motion.div
                      key={getRestaurantCardKey(restaurant)}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.03 }}
                      layout
                      onClick={() => openRestaurant(restaurant)}
                      className="cursor-pointer [&_a]:pointer-events-none [&_button]:pointer-events-auto"
                    >
                      <RestaurantCard restaurant={restaurant} />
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
                  {activeFilters.has("offers")
                    ? "No restaurants with active offers right now"
                    : "No restaurants match your filters"}
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setActiveFilters(new Set());
                    setSelectedCuisines([]);
                  }}
                >
                  Clear Filters
                </Button>
              </motion.div>
            )}
          </section>
        </div>
      </div>

      <CartSwitchRestaurantDialog
        open={switchDialogOpen}
        currentRestaurantName={switchDialogCurrentName}
        targetRestaurantName={switchDialogTargetName}
        onConfirm={confirmSwitchRestaurant}
        onCancel={cancelSwitchRestaurant}
      />
      <MenuItemCustomizeSheet
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        item={customizeItem}
        branchId={customizeBranchId}
        serviceType={serviceType}
        onConfirm={confirmCustomize}
        confirmLabel="Add to cart"
      />
    </AppLayout>
  );
};

export default Delivery;
