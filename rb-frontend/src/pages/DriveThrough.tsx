import { useMemo, useState } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Loader2, Star, Tag, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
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
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";

const filterChips: Array<{ id: BasicFilterId; label: string; icon?: React.ComponentType<{ className?: string }> }> = [
  { id: "all", label: "All" },
  { id: "rating", label: "Rating 4+", icon: Star },
  { id: "veg", label: "Pure Veg", icon: Leaf },
  { id: "fast", label: "Fast Delivery", icon: Zap },
  { id: "budget", label: "Under ₹200", icon: Tag },
  { id: "open", label: "Open Now", icon: Clock },
  { id: "offers", label: "Offers", icon: Flame },
];

const DriveThrough = () => {
  const navigate = useNavigate();
  const { location } = useLocation2();
  const city = location?.city;
  const { restaurants, loading, cityFilterUnconfirmed } = useServiceRestaurants("drive_through", city);
  const { offers: marketplaceOffers } = useMarketplaceOffers("drive_through", city);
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
        mode: "drive-through",
        offer: offerCode,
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
            <h1 className="font-heading text-xl font-bold">Drive Through</h1>
          </div>
        </div>

        <CityFilterHint show={cityFilterUnconfirmed} className="mt-4" />

        <div className="mt-4 rounded-2xl border bg-slate-100 px-4 py-3">
          <p className="text-sm font-semibold text-slate-700">Quick lane pickup for drivers</p>
          <p className="text-xs text-slate-600 mt-1">Select your vehicle and pickup window before you arrive.</p>
        </div>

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
                : "No drive-through restaurants available for this filter."}
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default DriveThrough;
