import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantMenuEmptyStateCopy } from "@/lib/restaurantMenuEmptyState";
import type { DishFoodFilter } from "@/lib/searchDishFilters";

type RestaurantMenuEmptyStateProps = {
  flatMenuCount: number;
  foodFilter: DishFoodFilter;
  onResetFilter?: () => void;
  className?: string;
};

export function RestaurantMenuEmptyState({
  flatMenuCount,
  foodFilter,
  onResetFilter,
  className,
}: RestaurantMenuEmptyStateProps) {
  const copy = getRestaurantMenuEmptyStateCopy(flatMenuCount, foodFilter);

  return (
    <div
      className={className ?? "rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-6 py-10 text-center"}
      role="status"
    >
      <p className="text-sm font-semibold text-gray-800">{copy.title}</p>
      <p className="mt-1 text-sm text-gray-500">{copy.subtitle}</p>
      {copy.showResetFilter && onResetFilter ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4 rounded-full"
          onClick={onResetFilter}
        >
          Show all items
        </Button>
      ) : null}
    </div>
  );
}

export function RestaurantMenuListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading menu">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
        Loading menu…
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-28 w-full rounded-2xl" />
      ))}
    </div>
  );
}
