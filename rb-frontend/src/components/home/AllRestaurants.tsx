import { restaurants } from "@/data/mockData";
import RestaurantCard from "./RestaurantCard";

const AllRestaurants = () => {
  const sorted = [...restaurants].sort((a, b) => a.distanceKm - b.distanceKm);
  return (
    <section className="px-4 mt-8 mb-8">
      <h2 className="text-lg font-heading font-semibold mb-4">All Restaurants</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {sorted.map((r) => (
          <RestaurantCard key={r.id} restaurant={r} />
        ))}
      </div>
    </section>
  );
};

export default AllRestaurants;
