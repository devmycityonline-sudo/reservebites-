import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, Flame, Leaf, Star, Tag, Zap } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import HeroBanner from "@/components/home/HeroBanner";
import ServiceCards from "@/components/home/ServiceCards";
import TrendingRestaurants from "@/components/home/TrendingRestaurants";
import { restaurants, type Restaurant } from "@/data/mockData";

type HomeRestaurant = Restaurant & { category: string[]; price: number };

const foodCategories = [
  { id: "biryani", label: "Biryani", img: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&q=80" },
  { id: "pizza", label: "Pizza", img: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&q=80" },
  { id: "burger", label: "Burger", img: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200&q=80" },
  { id: "south-indian", label: "South Indian", img: "https://images.unsplash.com/photo-1630383249896-424e482df921?w=200&q=80" },
  { id: "chinese", label: "Chinese", img: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&q=80" },
  { id: "sushi", label: "Sushi", img: "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=200&q=80" },
  { id: "healthy", label: "Healthy", img: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&q=80" },
  { id: "desserts", label: "Desserts", img: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=200&q=80" },
  { id: "beverages", label: "Beverages", img: "https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=200&q=80" },
  { id: "rolls", label: "Rolls", img: "https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=200&q=80" },
  { id: "pasta", label: "Pasta", img: "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=200&q=80" },
  { id: "thali", label: "Thali", img: "https://images.unsplash.com/photo-1546833998-877b37c2e5c6?w=200&q=80" },
  { id: "sandwich", label: "Sandwich", img: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=200&q=80" },
  { id: "ice-cream", label: "Ice Cream", img: "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=200&q=80" },
];

const infiniteCategories = [...foodCategories, ...foodCategories, ...foodCategories];

const filterChips = [
  { id: "all", label: "All", icon: null },
  { id: "rating", label: "Rating 4+", icon: Star },
  { id: "veg", label: "Pure Veg", icon: Leaf },
  { id: "fast", label: "Fast Delivery", icon: Zap },
  { id: "budget", label: "Under ₹200", icon: Tag },
  { id: "open", label: "Open Now", icon: Clock },
  { id: "offers", label: "Offers", icon: Flame },
];

const homeRestaurants: HomeRestaurant[] = restaurants.map((restaurant) => {
  const categoryMap: Record<string, string[]> = {
    "1": ["biryani", "thali", "south-indian"],
    "2": ["pizza", "pasta", "desserts", "beverages"],
    "3": ["chinese", "rolls", "sushi"],
    "4": ["healthy", "sandwich", "beverages"],
    "5": ["burger", "sandwich", "beverages"],
    "6": ["sushi", "healthy", "rolls"],
    "7": ["south-indian", "thali", "beverages"],
    "8": ["sandwich", "rolls", "beverages"],
  };

  return {
    ...restaurant,
    category: categoryMap[restaurant.id] ?? ["healthy"],
    price: restaurant.avgCostForTwo,
  };
});

const Index = () => {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const filteredRestaurants = useMemo(() => {
    let list = homeRestaurants;

    if (activeCategory) {
      list = list.filter((restaurant) => restaurant.category.includes(activeCategory));
    }

    switch (activeFilter) {
      case "rating":
        return list.filter((restaurant) => restaurant.rating >= 4.5);
      case "veg":
        return list.filter((restaurant) => restaurant.isVeg);
      case "fast":
        return list.filter((restaurant) => parseInt(restaurant.deliveryTime) <= 30);
      case "budget":
        return list.filter((restaurant) => restaurant.price <= 200);
      case "open":
        return list.filter((restaurant) => restaurant.isOpen);
      case "offers":
        return list.filter((restaurant) => Boolean(restaurant.offer));
      default:
        return list;
    }
  }, [activeCategory, activeFilter]);

  return (
    <AppLayout>
      <div className="container max-w-7xl pb-10">
        <HeroBanner />
        <div className="mt-5 px-4">
          <ServiceCards />
        </div>

        <section className="bg-[#FDF8F5] px-0 py-7 mt-8">
          <div className="px-4">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">What&apos;s on your mind?</h2>
                <p className="text-xs text-gray-400 mt-1">Tap a category to explore</p>
              </div>
            </div>

            <div className="overflow-x-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)]">
              <div className="category-track">
                {infiniteCategories.map((category, index) => {
                  const isActive = activeCategory === category.id;
                  return (
                    <button
                      key={`${category.id}-${index}`}
                      type="button"
                      onClick={() => navigate(`/category/${encodeURIComponent(category.label)}`)}
                      className="group flex w-[80px] shrink-0 flex-col items-center gap-2 transition-all duration-200 hover:-translate-y-0.5"
                    >
                      <div
                        className="h-[70px] w-[70px] rounded-full overflow-hidden transition-all duration-[300ms] group-hover:shadow-[0_8px_24px_rgba(232,97,44,0.35)]"
                        style={
                          isActive
                            ? { boxShadow: "0 0 0 3px #E8612C, 0 6px 20px rgba(232,97,44,0.25)" }
                            : { boxShadow: "0 4px 14px rgba(0,0,0,0.10)" }
                        }
                      >
                        <img
                          src={category.img}
                          alt={category.label}
                          loading="lazy"
                          className="h-full w-full rounded-full object-cover transition-transform duration-[300ms] ease-out group-hover:scale-[1.12]"
                        />
                      </div>
                      <div className="text-center text-[11px] font-medium text-gray-600 transition-colors duration-200 group-hover:text-[#E8612C]">
                        {category.label}
                      </div>
                      {isActive && <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-orange-500" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <style>{`
          @keyframes ticker {
            0% { transform: translateX(0); }
            100% { transform: translateX(-33.333%); }
          }

          .category-track {
            display: flex;
            gap: 24px;
            animation: ticker 45s linear infinite;
            width: max-content;
          }

          .category-track:hover {
            animation-play-state: paused;
          }
        `}</style>

        <div className="px-4 mt-6 border-t border-gray-100" />

        <section className="px-4 mt-6">
          <h2 className="text-xl font-bold text-gray-900">Nearby Restaurants</h2>
          <div className="mt-4 overflow-x-auto scrollbar-hide">
            <div className="flex items-center gap-2 pb-1 w-max">
              {filterChips.map((chip) => {
                const isActive = activeFilter === chip.id;
                const Icon = chip.icon;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={[
                      "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap",
                      isActive
                        ? "bg-orange-500 text-white border-orange-500"
                        : "bg-white border-gray-200 text-gray-600 hover:border-orange-300 hover:text-orange-500",
                    ].join(" ")}
                  >
                    {Icon && <Icon size={11} />}
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
            {filteredRestaurants.map((restaurant) => (
              <button
                key={restaurant.id}
                type="button"
                onClick={() => navigate(`/restaurant/${restaurant.id}`)}
                className="group text-left"
              >
                <div className="relative overflow-hidden rounded-2xl bg-white shadow-sm transition-shadow hover:shadow-lg">
                  <div className="relative h-32 overflow-hidden rounded-t-2xl">
                    <img
                      src={restaurant.image}
                      alt={restaurant.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {restaurant.offer && (
                      <div className="absolute top-0 left-0 rounded-br-xl bg-orange-500 px-2 py-1 text-[10px] font-bold text-white">
                        {restaurant.offer}
                      </div>
                    )}
                    <div className="absolute top-0 right-0 flex items-center gap-1 rounded-bl-xl bg-[#1D9E75] px-2 py-1 text-[11px] font-bold text-white">
                      <Star className="h-3 w-3 fill-current" />
                      {restaurant.rating}
                    </div>
                    {!restaurant.isOpen && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-t-2xl bg-black/40 text-sm font-semibold text-white">
                        Currently Closed
                      </div>
                    )}
                  </div>

                  <div className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-gray-900 line-clamp-1">{restaurant.name}</h3>
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-gray-500 line-clamp-1">
                      <span>{restaurant.cuisine.join(", ")}</span>
                      {restaurant.isVeg && <span className="inline-block h-2 w-2 rounded-[2px] bg-green-600" />}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500">
                      <span>{restaurant.deliveryTime}</span>
                      <span>{restaurant.distance}</span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <TrendingRestaurants />
      </div>
    </AppLayout>
  );
};

export default Index;
