import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import RestaurantCard from "@/components/home/RestaurantCard";
import { SlidersHorizontal, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { publicApi } from "@/services/customerApi";
import type { RestaurantCard as CustomerRestaurantCard, RestaurantListParams } from "@/types/customer";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import { restaurantRatingValue } from "@/lib/restaurantRating";
const filters = ["All", "Rating 4.0+", "Pure Veg", "Offers", "₹₹", "₹₹₹"];

const RestaurantListing = () => {
  const [searchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeCuisine, setActiveCuisine] = useState<string | null>(null);
  const [restaurants, setRestaurants] = useState<CustomerRestaurantCard[]>([]);
  const [cuisineOptions, setCuisineOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    publicApi
      .getPublicRestaurants({ page_size: 100 })
      .then((res) => {
        const cuisineSet = new Set<string>();
        res.data.forEach((restaurant) => {
          restaurant.cuisine_types.forEach((cuisine) => cuisineSet.add(cuisine));
        });
        setCuisineOptions(Array.from(cuisineSet).sort());
      })
      .catch(() => setCuisineOptions([]));
  }, []);
  const apiParams = useMemo((): RestaurantListParams => {
    const params: RestaurantListParams = {};
    const city = searchParams.get("city");
    const search = searchParams.get("search");
    const cuisine = searchParams.get("cuisine");
    const serviceType = searchParams.get("service_type");
    const priceRange = searchParams.get("price_range");

    if (city) params.city = city;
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

  useEffect(() => {
    setLoading(true);
    publicApi
      .getPublicRestaurants({ ...apiParams, page_size: 100 })
      .then((res) => setRestaurants(res.data))
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, [apiParams]);
  const filtered = useMemo(() => {
    return restaurants.filter((r) => {
      if (activeFilter === "Rating 4.0+" && restaurantRatingValue(r.avg_rating) < 4.0) return false;
      if (activeFilter === "Offers") return false;
      return true;
    });
  }, [restaurants, activeFilter]);

  return (
    <AppLayout>
      <PageContainer>
        <div className="flex items-center gap-3 mb-4">
          <h1 className="text-2xl font-heading font-bold">Restaurants</h1>
          <span className="text-muted-foreground text-sm">{filtered.length} places</span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-hide">
          <button className="flex items-center gap-1 px-3 py-2 rounded-lg border text-sm font-medium">
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors",
                activeFilter === f
                  ? "gradient-primary text-primary-foreground"
                  : "border text-muted-foreground hover:text-foreground"
              )}
            >
              {f === "Rating 4.0+" && <Star className="h-3 w-3 inline mr-1" />}
              {f}
            </button>
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-4 mb-4 scrollbar-hide">
          {cuisineOptions.slice(0, 12).map((c) => (
            <button
              key={c}
              onClick={() => setActiveCuisine(activeCuisine === c ? null : c)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors",
                activeCuisine === c
                  ? "bg-primary text-primary-foreground"
                  : "bg-accent text-accent-foreground hover:bg-primary/10"
              )}
            >
              {c}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-56 rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((r) => (
              <RestaurantCard key={getRestaurantCardKey(r)} restaurant={r} />
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="text-center py-20">
            <p className="text-muted-foreground text-lg">No restaurants match your filters</p>
            <button onClick={() => { setActiveFilter("All"); setActiveCuisine(null); }} className="text-primary font-medium mt-2">
              Clear all filters
            </button>
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default RestaurantListing;
