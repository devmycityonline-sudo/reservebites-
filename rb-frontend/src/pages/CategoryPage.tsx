import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Flame, Leaf, Star, Tag, Zap, Clock } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { restaurants } from "@/data/mockData";

type FilterId = "all" | "rating" | "veg" | "fast" | "budget" | "open" | "offers";

const filterChips: Array<{ id: FilterId; label: string; icon?: React.ComponentType<{ className?: string }> }> = [
  { id: "all", label: "All" },
  { id: "rating", label: "Rating 4+", icon: Star },
  { id: "veg", label: "Pure Veg", icon: Leaf },
  { id: "fast", label: "Fast Delivery", icon: Zap },
  { id: "budget", label: "Under ₹200", icon: Tag },
  { id: "open", label: "Open Now", icon: Clock },
  { id: "offers", label: "Offers", icon: Flame },
];

const categoryMatchers: Record<string, string[]> = {
  biryani: ["biryani", "mughlai", "north indian"],
  pizza: ["pizza", "italian"],
  burger: ["burger", "american", "fast food"],
  "south indian": ["south indian", "dosa"],
  chinese: ["chinese", "thai"],
  sushi: ["sushi", "japanese", "korean"],
  healthy: ["healthy", "salads", "mediterranean"],
  desserts: ["dessert", "desserts"],
  beverages: ["beverages", "drinks"],
  rolls: ["rolls", "wrap"],
  pasta: ["pasta", "italian"],
  thali: ["thali", "north indian", "south indian"],
  sandwich: ["sandwich", "fast food"],
  "ice cream": ["dessert", "ice cream"],
};

const CategoryPage = () => {
  const navigate = useNavigate();
  const { categoryName } = useParams();
  const [activeFilter, setActiveFilter] = useState<FilterId>("all");

  const decodedCategory = decodeURIComponent(categoryName ?? "").trim();
  const normalizedCategory = decodedCategory.toLowerCase();
  const terms = categoryMatchers[normalizedCategory] ?? [normalizedCategory];

  const categoryRestaurants = useMemo(() => {
    return restaurants.filter((restaurant) => {
      const cuisineBlob = restaurant.cuisine.join(" ").toLowerCase();
      const nameBlob = restaurant.name.toLowerCase();
      return terms.some((term) => cuisineBlob.includes(term) || nameBlob.includes(term));
    });
  }, [terms]);

  const filteredRestaurants = useMemo(() => {
    switch (activeFilter) {
      case "rating":
        return categoryRestaurants.filter((restaurant) => restaurant.rating >= 4);
      case "veg":
        return categoryRestaurants.filter((restaurant) => restaurant.isVeg);
      case "fast":
        return categoryRestaurants.filter((restaurant) => parseInt(restaurant.deliveryTime, 10) <= 30);
      case "budget":
        return categoryRestaurants.filter((restaurant) => restaurant.avgCostForTwo <= 200);
      case "open":
        return categoryRestaurants.filter((restaurant) => restaurant.isOpen);
      case "offers":
        return categoryRestaurants.filter((restaurant) => Boolean(restaurant.offer));
      default:
        return categoryRestaurants;
    }
  }, [activeFilter, categoryRestaurants]);

  return (
    <AppLayout>
      <div className="container max-w-7xl pb-10 px-4">
        <div className="sticky top-16 z-30 bg-background/95 backdrop-blur border-b py-3 mb-4">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="font-heading text-xl font-bold">{decodedCategory || "Category"}</h1>
          </div>
        </div>

        <div className="sticky top-[122px] z-20 bg-background/95 backdrop-blur border-b pb-3 mb-6">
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

        {filteredRestaurants.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRestaurants.map((restaurant) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border bg-card p-10 text-center">
            <p className="text-muted-foreground">No restaurants found for this category with the selected filters.</p>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default CategoryPage;