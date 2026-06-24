import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import HeroBanner from "@/components/home/HeroBanner";
import ServiceCards from "@/components/home/ServiceCards";
import TrendingRestaurants from "@/components/home/TrendingRestaurants";
import RestaurantCard from "@/components/home/RestaurantCard";
import { categoryApi, type FoodCategory } from "@/services/catalogService";
import { restaurantApi } from "@/services/customerApi";
import { categoryToSlug } from "@/lib/categorySlug";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";

const CATEGORY_PLACEHOLDER =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";

const Index = () => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [discoverRestaurants, setDiscoverRestaurants] = useState<RestaurantCardType[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);

  useEffect(() => {
    categoryApi
      .list()
      .then((res) => setCategories(res.data))
      .catch(() => setCategories([]))
      .finally(() => setCategoriesLoading(false));
  }, []);

  useEffect(() => {
    restaurantApi
      .list()
      .then((res) => setDiscoverRestaurants(res.data))
      .catch(() => setDiscoverRestaurants([]))
      .finally(() => setRestaurantsLoading(false));
  }, []);

  const infiniteCategories = useMemo(() => {
    if (!categories.length) return [];
    return [...categories, ...categories, ...categories];
  }, [categories]);

  const handleCategoryClick = (categoryName: string) => {
    navigate(`/category/${categoryToSlug(categoryName)}`);
  };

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
                <p className="text-xs text-gray-400 mt-1">Tap a category to explore dishes</p>
              </div>
            </div>

            {categoriesLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : categories.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No categories yet. Superadmin can add them from Admin → Categories.
              </p>
            ) : (
              <div className="overflow-x-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)]">
                <div className="category-track">
                  {infiniteCategories.map((category, index) => (
                    <button
                      key={`${category.id}-${index}`}
                      type="button"
                      onClick={() => handleCategoryClick(category.name)}
                      className="group flex w-[80px] shrink-0 flex-col items-center gap-2 transition-all duration-200 hover:-translate-y-0.5"
                    >
                      <div
                        className="h-[70px] w-[70px] rounded-full overflow-hidden transition-all duration-[300ms] group-hover:shadow-[0_8px_24px_rgba(232,71,26,0.35)]"
                        style={{ boxShadow: "0 4px 14px rgba(0,0,0,0.10)" }}
                      >
                        <img
                          src={category.image || CATEGORY_PLACEHOLDER}
                          alt={category.name}
                          loading="lazy"
                          className="h-full w-full rounded-full object-cover transition-transform duration-[300ms] ease-out group-hover:scale-[1.12]"
                        />
                      </div>
                      <div className="text-center text-[11px] font-medium text-gray-600 transition-colors duration-200 group-hover:text-[#E8471A]">
                        {category.name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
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

          {restaurantsLoading ? (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-56 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : discoverRestaurants.length === 0 ? (
            <div className="mt-8 rounded-2xl border bg-white p-10 text-center">
              <p className="text-muted-foreground">No restaurants available yet.</p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {discoverRestaurants.map((restaurant) => (
                <RestaurantCard key={getRestaurantCardKey(restaurant)} restaurant={restaurant} />
              ))}
            </div>
          )}
        </section>

        <TrendingRestaurants restaurants={discoverRestaurants} loading={restaurantsLoading} />
      </div>
    </AppLayout>
  );
};

export default Index;
