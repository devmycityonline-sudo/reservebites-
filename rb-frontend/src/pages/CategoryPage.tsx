import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { categoryApi, type FoodCategory } from "@/services/catalogService";
import { publicApi } from "@/services/customerApi";
import { categoryNameFromSlug, displayCategoryTitle } from "@/lib/categorySlug";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";

const CategoryPage = () => {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantCardType[]>([]);
  const [loading, setLoading] = useState(true);

  const categoryName = useMemo(() => {
    if (!slug) return null;
    return categoryNameFromSlug(slug, categories);
  }, [slug, categories]);

  const pageTitle = displayCategoryTitle(slug ?? "", categoryName);

  useEffect(() => {
    categoryApi
      .list()
      .then((res) => setCategories(res.data))
      .catch(() => setCategories([]))
      .finally(() => setCategoriesLoaded(true));
  }, []);

  useEffect(() => {
    if (!slug || !categoriesLoaded) return;

    const queryCategory = categoryName ?? pageTitle;
    setLoading(true);

    publicApi
      .getPublicRestaurants({ category: queryCategory, page_size: 100 })
      .then((res) => setRestaurants(res.data))
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, [slug, categoriesLoaded, categoryName, pageTitle]);

  return (
    <AppLayout>
      <div className="container max-w-7xl pb-10 px-4">
        <div className="sticky top-16 z-30 bg-background/95 backdrop-blur border-b py-3 mb-6">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate("/")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="font-heading text-xl font-bold capitalize">{pageTitle}</h1>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : restaurants.length > 0 ? (
          <div className={RESTAURANT_CARD_GRID_CLASS}>
            {restaurants.map((restaurant) => (
              <RestaurantCard key={getRestaurantCardKey(restaurant)} restaurant={restaurant} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border bg-card p-10 text-center">
            <p className="text-muted-foreground">
              No restaurants have this category enabled on their menu yet.
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default CategoryPage;
