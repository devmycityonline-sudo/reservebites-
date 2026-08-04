import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import { restaurantRatingValue } from "@/lib/restaurantRating";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS, RestaurantCardSkeleton } from "./RestaurantCard";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

type TrendingRestaurantsProps = {
  restaurants: CustomerRestaurantCard[];
  loading?: boolean;
};

const TrendingRestaurants = ({ restaurants, loading }: TrendingRestaurantsProps) => {
  const featured = restaurants.filter((r) => restaurantRatingValue(r.avg_rating) >= 4.3).slice(0, 6);

  return (
    <section className="px-4 md:px-6 lg:px-8 xl:px-10 mt-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-heading font-semibold">Trending Now 🔥</h2>
        <Link to="/restaurants" className="text-primary text-sm font-medium flex items-center gap-1 hover:underline">
          See all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      {loading ? (
        <div className={RESTAURANT_CARD_GRID_CLASS}>
          {Array.from({ length: 4 }).map((_, i) => (
            <RestaurantCardSkeleton key={i} />
          ))}
        </div>
      ) : featured.length === 0 ? (
        <div className="rounded-2xl border bg-white p-10 text-center">
          <p className="text-muted-foreground">No trending restaurants available yet.</p>
        </div>
      ) : (
        <div className={RESTAURANT_CARD_GRID_CLASS}>
          {featured.map((r) => (
            <RestaurantCard key={getRestaurantCardKey(r)} restaurant={r} />
          ))}
        </div>
      )}
    </section>
  );
};

export default TrendingRestaurants;
