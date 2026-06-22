import { restaurants } from "@/data/mockData";
import RestaurantCard from "./RestaurantCard";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const TrendingRestaurants = () => {
  const featured = restaurants.filter((r) => r.featured);
  return (
    <section className="px-4 mt-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-heading font-semibold">Trending Now 🔥</h2>
        <Link to="/restaurants" className="text-primary text-sm font-medium flex items-center gap-1 hover:underline">
          See all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {featured.map((r) => (
          <RestaurantCard key={r.id} restaurant={r} />
        ))}
      </div>
    </section>
  );
};

export default TrendingRestaurants;
