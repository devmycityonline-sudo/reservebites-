import { Loader2 } from "lucide-react";
import RestaurantCard from "@/components/home/RestaurantCard";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";

interface SearchResultsProps {
  visible: boolean;
  loading: boolean;
  isRefetching?: boolean;
  results: CustomerRestaurantCard[];
  queryLabel: string;
}

const SearchResults = ({ visible, loading, isRefetching = false, results, queryLabel }: SearchResultsProps) => {
  if (!visible) return null;

  if (loading && results.length === 0) {
    return (
      <div className="mt-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-56 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!loading && results.length === 0) {
    return (
      <div className="mt-8 text-center py-16">
        <p className="text-4xl mb-3">🔍</p>
        <p className="text-muted-foreground">No restaurants found for &ldquo;{queryLabel}&rdquo;</p>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <p className="text-sm text-muted-foreground mb-4 flex items-center gap-2">
        <span>
          {results.length} result{results.length === 1 ? "" : "s"} for &ldquo;{queryLabel}&rdquo;
        </span>
        {isRefetching ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : null}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {results.map((restaurant) => (
          <RestaurantCard key={getRestaurantCardKey(restaurant)} restaurant={restaurant} />
        ))}
      </div>
    </div>
  );
};

export default SearchResults;
