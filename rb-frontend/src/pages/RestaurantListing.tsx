import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { ChevronDown, SlidersHorizontal, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { publicApi } from "@/services/customerApi";
import type { RestaurantListParams } from "@/types/customer";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import { restaurantRatingValue } from "@/lib/restaurantRating";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import { useCityScopedPublicRestaurants } from "@/hooks/useCityScopedPublicRestaurants";

const filters = ["All", "Rating 4.0+", "Pure Veg", "Offers", "₹₹", "₹₹₹"];

const RestaurantListing = () => {
  const [searchParams] = useSearchParams();
  const gridPageSize = useRestaurantGridPageSize(2);
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeCuisine, setActiveCuisine] = useState<string | null>(null);
  const [cuisineOptions, setCuisineOptions] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(gridPageSize);

  const apiParams = useMemo((): RestaurantListParams => {
    const params: RestaurantListParams = {};
    const search = searchParams.get("search");
    const cuisine = searchParams.get("cuisine");
    const serviceType = searchParams.get("service_type");
    const priceRange = searchParams.get("price_range");

    if (search) params.search = search;
    if (cuisine) params.cuisine = cuisine;
    if (serviceType) params.service_type = serviceType;
    if (priceRange) params.price_range = priceRange;
    if (activeCuisine) params.cuisine = activeCuisine;
    if (activeFilter === "Pure Veg") params.pure_veg = true;
    if (activeFilter === "₹₹") params.price_range = "mid";
    if (activeFilter === "₹₹₹") params.price_range = "premium";
    return params;
  }, [searchParams, activeCuisine, activeFilter]);

  const urlCity = searchParams.get("city");

  const { restaurants, loading, browseCity, scopedCityLabel } = useCityScopedPublicRestaurants({
    urlCity,
    listingParams: apiParams,
  });

  useEffect(() => {
    const params: RestaurantListParams = { page_size: 100, ...apiParams };
    if (scopedCityLabel) params.city = scopedCityLabel;
    else if (browseCity) params.city = browseCity;

    publicApi
      .getPublicRestaurants(params)
      .then((res) => {
        const cuisineSet = new Set<string>();
        res.data.forEach((restaurant) => {
          restaurant.cuisine_types.forEach((cuisine) => cuisineSet.add(cuisine));
        });
        setCuisineOptions(Array.from(cuisineSet).sort());
      })
      .catch(() => setCuisineOptions([]));
  }, [apiParams, browseCity, scopedCityLabel]);

  useEffect(() => {
    setVisibleCount(gridPageSize);
  }, [activeFilter, activeCuisine, gridPageSize, restaurants.length, browseCity]);

  const filtered = useMemo(() => {
    return restaurants.filter((r) => {
      if (activeFilter === "Rating 4.0+" && restaurantRatingValue(r.avg_rating) < 4.0) return false;
      if (activeFilter === "Offers") return false;
      return true;
    });
  }, [restaurants, activeFilter]);

  const hasMore = visibleCount < filtered.length;
  const visibleRestaurants = filtered.slice(0, visibleCount);

  return (
    <AppLayout>
      <PageContainer>
        <div className="mb-4 flex items-center gap-3">
          <h1 className="font-heading text-2xl font-bold">Restaurants</h1>
          <span className="text-sm text-muted-foreground">{filtered.length} places</span>
        </div>

        <CityFilterHint className="mb-4" />

        <div className="mb-4 flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          <button type="button" className="flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-medium">
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFilter(f)}
              className={cn(
                "whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                activeFilter === f
                  ? "gradient-primary text-primary-foreground"
                  : "border text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "Rating 4.0+" && <Star className="mr-1 inline h-3 w-3" />}
              {f}
            </button>
          ))}
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-4 scrollbar-hide">
          {cuisineOptions.slice(0, 12).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setActiveCuisine(activeCuisine === c ? null : c)}
              className={cn(
                "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                activeCuisine === c
                  ? "bg-primary text-primary-foreground"
                  : "bg-accent text-accent-foreground hover:bg-primary/10",
              )}
            >
              {c}
            </button>
          ))}
        </div>

        {loading ? (
          <div className={RESTAURANT_CARD_GRID_CLASS}>
            {Array.from({ length: gridPageSize }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : (
          <>
            <div className={RESTAURANT_CARD_GRID_CLASS}>
              {visibleRestaurants.map((r) => (
                <RestaurantCard key={getRestaurantCardKey(r)} restaurant={r} />
              ))}
            </div>

            {hasMore ? (
              <div className="mt-8 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + gridPageSize, filtered.length))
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

        {!loading && filtered.length === 0 && (
          <div className="py-20 text-center">
            <p className="text-lg text-muted-foreground">No restaurants match your filters</p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter("All");
                setActiveCuisine(null);
              }}
              className="mt-2 font-medium text-primary"
            >
              Clear all filters
            </button>
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default RestaurantListing;
