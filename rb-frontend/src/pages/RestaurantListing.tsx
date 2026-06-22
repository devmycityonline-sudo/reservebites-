import { useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { restaurants, cuisines } from "@/data/mockData";
import RestaurantCard from "@/components/home/RestaurantCard";
import { SlidersHorizontal, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const filters = ["All", "Rating 4.0+", "Pure Veg", "Offers", "₹₹", "₹₹₹"];

const RestaurantListing = () => {
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeCuisine, setActiveCuisine] = useState<string | null>(null);

  const filtered = restaurants.filter((r) => {
    if (activeFilter === "Rating 4.0+" && r.rating < 4.0) return false;
    if (activeFilter === "Pure Veg" && !r.isVeg) return false;
    if (activeFilter === "Offers" && !r.offer) return false;
    if (activeFilter === "₹₹" && r.priceRange !== "₹₹") return false;
    if (activeFilter === "₹₹₹" && r.priceRange !== "₹₹₹") return false;
    if (activeCuisine && !r.cuisine.includes(activeCuisine)) return false;
    return true;
  });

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
          {cuisines.slice(0, 8).map((c) => (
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>

        {filtered.length === 0 && (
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
