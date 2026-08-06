import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bike,
  Clock,
  Flame,
  Leaf,
  MapPin,
  Star,
  Tag,
  Truck,
  UtensilsCrossed,
  Zap,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import { DeliveryDishCarousel } from "@/components/delivery/DeliveryDishCarousel";
import { DeliveryLiveOffersCarousel } from "@/components/delivery/DeliveryLiveOffersCarousel";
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
  { id: "free_delivery", label: "Free delivery", icon: Truck },
  { id: "non_veg", label: "Non-Veg only", icon: UtensilsCrossed },
];

const formatCountdown = (targetMs: number) => {
  const diff = Math.max(0, targetMs - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
};

const Delivery = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { location } = useLocation2();
  const city = location?.city;
  const [activeFilters, setActiveFilters] = useState<Set<BasicFilterId>>(new Set());
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortId>("relevance");
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  const [cuisineOptions, setCuisineOptions] = useState<string[]>([]);

  const filterKey = useMemo(() => [...activeFilters].sort().join(","), [activeFilters]);
  const cuisineKey = useMemo(() => [...selectedCuisines].sort().join(","), [selectedCuisines]);
  const listingParams = useMemo(
    () => listingFiltersToApiParams(activeFilters, sortBy, selectedCuisines),
    [filterKey, cuisineKey, sortBy],
  );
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
      setTimeLeft({
        days: next.days,
        hours: next.hours,
        minutes: next.minutes,
        seconds: next.seconds,
      });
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
  const dishesHeading = filtersActive ? "Dishes matching filters" : "What people are ordering";
  const loading = restaurantsLoading;

  return (
    <AppLayout>
      <div className="min-h-screen bg-gradient-to-b from-brand-cream via-[#fffaf6] to-[#f7f4f0]">
        {/* Page header */}
        <div className="sticky top-16 z-40 border-b border-black/[0.05] bg-white/90 shadow-sm backdrop-blur-md">
          <div className="container flex max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => navigate(-1)}
                className="shrink-0 rounded-full hover:bg-brand-soft"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-orange/15 text-brand-deep">
                    <Bike className="h-4 w-4" />
                  </span>
                  <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900">
                    Delivery
                  </h1>
                </div>
                {location ? (
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground md:hidden">
                    <MapPin className="h-3 w-3 shrink-0 text-brand-orange" />
                    {location.area}, {location.city}
                  </p>
                ) : null}
              </div>
            </div>
            {location ? (
              <span className="hidden max-w-[45%] items-center gap-1 truncate rounded-full bg-brand-soft/80 px-3 py-1.5 text-xs font-medium text-brand-deep md:inline-flex">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {location.area}, {location.city}
              </span>
            ) : null}
          </div>
        </div>

        <div className="container max-w-7xl px-4 pb-12 md:px-6">
          <CityFilterHint show={cityFilterUnconfirmed} className="mt-4" />

          {/* Live offers */}
          {!offersLoading && offers.length > 0 ? (
            <motion.section
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-orange to-brand-deep text-white shadow-md shadow-brand-orange/30">
                    <Flame className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900">
                      Live Offers
                    </h2>
                    <p className="text-[11px] text-slate-500">Grab deals before they expire</p>
                  </div>
                </div>
                {nearestOfferEnd && Number.isFinite(nearestOfferEnd) ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-orange/20 bg-white px-3 py-1.5 shadow-sm">
                    <Clock className="h-3.5 w-3.5 text-brand-orange" />
                    <span className="text-[11px] font-semibold text-brand-deep">
                      {timeLeft.days > 0
                        ? `${timeLeft.days}d ${timeLeft.hours}h left`
                        : `${String(timeLeft.hours).padStart(2, "0")}:${String(timeLeft.minutes).padStart(2, "0")}:${String(timeLeft.seconds).padStart(2, "0")}`}
                    </span>
                  </div>
                ) : null}
              </div>

              <DeliveryLiveOffersCarousel
                offers={offers.slice(0, 12)}
                onOfferClick={handleDealClick}
              />
            </motion.section>
          ) : offersLoading ? (
            <div className="mt-6 flex gap-3.5 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-[10.5rem] w-[11.5rem] shrink-0 animate-pulse rounded-[1.35rem] bg-white/80" />
              ))}
            </div>
          ) : null}

          {/* Filters */}
          <div className="sticky top-[calc(64px+57px)] z-30 -mx-4 mt-6 border-y border-black/[0.05] bg-white/95 px-4 py-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] backdrop-blur-md md:-mx-6 md:px-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">
                Filters
              </p>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortId)}>
                <SelectTrigger className="h-9 w-[150px] shrink-0 rounded-full border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  {DELIVERY_SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id} className="text-sm">
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto scrollbar-hide">
              <div className="flex w-max items-center gap-2.5">
                {filterChips.map((chip) => {
                  const Icon = chip.icon;
                  const active =
                    chip.id === "all"
                      ? activeFilters.size === 0 && selectedCuisines.length === 0
                      : activeFilters.has(chip.id);
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => toggleFilter(chip.id)}
                      className={cn(
                        "inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition-all duration-200",
                        "rb-focus-ring motion-safe:active:scale-[0.97]",
                        active
                          ? "bg-gradient-to-r from-brand-orange to-brand-deep text-white shadow-md shadow-brand-orange/30"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-brand-orange/40 hover:bg-brand-soft/70 hover:text-brand-deep",
                      )}
                    >
                      {Icon ? (
                        <span
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full",
                            active ? "bg-white/20" : "bg-slate-100 text-slate-500",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {cuisineOptions.length > 0 ? (
              <div className="mt-3.5 border-t border-dashed border-slate-200/80 pt-3.5">
                <div className="mb-2.5 flex items-center gap-2">
                  <UtensilsCrossed className="h-3.5 w-3.5 text-slate-400" />
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">
                    Cuisine
                  </p>
                </div>
                <div className="overflow-x-auto scrollbar-hide">
                  <div className="flex w-max gap-2 pb-0.5">
                    {cuisineOptions.map((cuisine) => {
                      const active = selectedCuisines.includes(cuisine);
                      return (
                        <button
                          key={cuisine}
                          type="button"
                          onClick={() => toggleCuisine(cuisine)}
                          className={cn(
                            "whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-all duration-200 rb-focus-ring",
                            active
                              ? "bg-brand-soft text-brand-deep ring-1 ring-brand-orange/40 shadow-sm"
                              : "bg-slate-50 text-slate-600 hover:bg-brand-cream hover:text-brand-deep",
                          )}
                        >
                          {cuisine}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            <p className="mt-3.5 text-sm font-medium text-slate-500">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-bold text-slate-800">
                {filteredRestaurants.length}
              </span>{" "}
              restaurant{filteredRestaurants.length !== 1 ? "s" : ""} found
              {cityFilterUsed ? ` in ${cityFilterUsed}` : ""}
            </p>
          </div>

          {/* Dishes */}
          {dishesLoading || dishes.length > 0 || filtersActive ? (
            <section className="mt-7">
              <div className="mb-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-deep/70">
                    Popular near you
                  </p>
                  <h2 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    {dishesHeading}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                    Hot picks — add to cart in one tap
                  </p>
                </div>
              </div>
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
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-8 text-center text-sm text-muted-foreground">
                  No dishes match your filters right now.
                </div>
              )}
            </section>
          ) : null}

          {/* Restaurants */}
          <section className="mt-10">
            <div className="mb-4">
              <h2 className="font-heading text-lg font-bold text-slate-900">Restaurants near you</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Browse outlets delivering to your area
              </p>
            </div>
            {loading ? (
              <div className={RESTAURANT_CARD_GRID_CLASS}>
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="h-56 animate-pulse rounded-2xl bg-white/80" />
                ))}
              </div>
            ) : (
              <motion.div key={restaurantsListKey} layout className={RESTAURANT_CARD_GRID_CLASS}>
                <AnimatePresence mode="popLayout">
                  {filteredRestaurants.map((restaurant, index) => (
                    <motion.div
                      key={getRestaurantCardKey(restaurant)}
                      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
                      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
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

            {!loading && filteredRestaurants.length === 0 ? (
              <div className="mt-10 rounded-3xl border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  {activeFilters.has("offers")
                    ? "No restaurants with active offers right now"
                    : "No restaurants match your filters"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Try clearing filters or picking another area.</p>
                <Button
                  variant="outline"
                  className="mt-5 rounded-full border-brand-orange/40 text-brand-deep hover:bg-brand-soft"
                  onClick={() => {
                    setActiveFilters(new Set());
                    setSelectedCuisines([]);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ) : null}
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
