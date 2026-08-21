import { useMemo, useState } from "react";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, Loader2, SearchX, Star, Store, UtensilsCrossed } from "lucide-react";

import RestaurantCard, {
  RESTAURANT_CARD_GRID_CLASS,
  RESTAURANT_CARD_MEDIA_CLASS,
} from "@/components/home/RestaurantCard";
import DishSearchCard from "@/components/search/DishSearchCard";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getRestaurantCardKey } from "@/lib/restaurantBranch";
import {
  applyDishResultFilters,
  type DishFoodFilter,
  type DishSortOption,
} from "@/lib/searchDishFilters";
import { DISH_SORT_CHIP_LABELS } from "@/lib/searchDishSortLabels";
import type { MenuItemSearchResult, RestaurantCard as CustomerRestaurantCard } from "@/types/customer";

interface SearchResultsProps {
  visible: boolean;
  loading: boolean;
  isRefetching?: boolean;
  results: CustomerRestaurantCard[];
  dishResults: MenuItemSearchResult[];
  queryLabel: string;
  showDishes?: boolean;
  cuisineSuggestions?: string[];
  onCuisineSuggestion?: (cuisine: string) => void;
  foodFilter?: DishFoodFilter;
  onFoodFilterChange?: (filter: DishFoodFilter) => void;
  getDishQuantity: (menuItemId: number) => number;
  onDishAdd: (dish: MenuItemSearchResult) => void;
  onDishIncrease: (dish: MenuItemSearchResult) => void;
  onDishDecrease: (dish: MenuItemSearchResult) => void;
  dishActionLoadingId: number | null;
}

function SearchSectionHeader({
  title,
  count,
  icon,
}: {
  title: string;
  count: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="font-heading text-lg font-semibold flex items-center gap-2 text-foreground">
        {icon}
        {title}
      </h2>
      <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
        {count}
      </span>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:border-primary/30",
      )}
    >
      {children}
    </button>
  );
}

function RestaurantResultsSkeleton() {
  return (
    <div className={RESTAURANT_CARD_GRID_CLASS}>
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-xl border bg-card">
          <Skeleton className={cn(RESTAURANT_CARD_MEDIA_CLASS, "rounded-none")} />
          <div className="space-y-2 p-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function DishResultsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border bg-card">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-4">
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-6 w-1/4" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

const SearchResults = ({
  visible,
  loading,
  isRefetching = false,
  results,
  dishResults,
  queryLabel,
  showDishes = true,
  cuisineSuggestions = [],
  onCuisineSuggestion,
  foodFilter: foodFilterProp,
  onFoodFilterChange,
  getDishQuantity,
  onDishAdd,
  onDishIncrease,
  onDishDecrease,
  dishActionLoadingId,
}: SearchResultsProps) => {
  const [foodFilterInternal, setFoodFilterInternal] = useState<DishFoodFilter>("all");
  const foodFilter = foodFilterProp ?? foodFilterInternal;
  const setFoodFilter = (next: DishFoodFilter) => {
    onFoodFilterChange?.(next);
    if (foodFilterProp === undefined) setFoodFilterInternal(next);
  };
  const [dishSort, setDishSort] = useState<DishSortOption>("relevance");

  const filteredDishes = useMemo(
    () => applyDishResultFilters(dishResults, { foodFilter, sort: dishSort }),
    [dishResults, foodFilter, dishSort],
  );

  if (!visible) return null;

  const hasRestaurants = results.length > 0;
  const hasDishes = showDishes && dishResults.length > 0;
  const hasFilteredDishes = showDishes && filteredDishes.length > 0;
  const hasAnyResults = hasRestaurants || hasDishes;
  const totalCount = results.length + (showDishes ? filteredDishes.length : 0);
  const dishFiltersActive = foodFilter !== "all" || dishSort !== "relevance";

  if (loading && !hasAnyResults) {
    return (
      <div className="mt-8 space-y-10">
        <section>
          <SearchSectionHeader title="Restaurants" count={0} icon={<Store className="h-4 w-4 text-primary" />} />
          <RestaurantResultsSkeleton />
        </section>
        {showDishes ? (
          <section>
            <SearchSectionHeader title="Dishes" count={0} icon={<UtensilsCrossed className="h-4 w-4 text-primary" />} />
            <DishResultsSkeleton />
          </section>
        ) : null}
      </div>
    );
  }

  if (!loading && !hasAnyResults) {
    const suggestions = cuisineSuggestions.slice(0, 3);
    return (
      <div className="mt-10 rounded-2xl border border-dashed bg-card/60 px-6 py-16 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <SearchX className="h-7 w-7 text-muted-foreground" />
        </div>
        <h2 className="font-heading text-lg font-semibold">No matches found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn&apos;t find restaurants or dishes for &ldquo;{queryLabel}&rdquo;.
        </p>
        {suggestions.length > 0 ? (
          <div className="mt-6">
            <p className="mb-3 text-sm font-medium text-foreground">Try exploring a cuisine instead</p>
            <div className="flex flex-wrap justify-center gap-2">
              {suggestions.map((cuisine) => (
                <button
                  key={cuisine}
                  type="button"
                  onClick={() => onCuisineSuggestion?.(cuisine)}
                  className="rounded-full border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  {cuisine}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different spelling or a shorter keyword.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-10">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>
          {totalCount} result{totalCount === 1 ? "" : "s"} for &ldquo;{queryLabel}&rdquo;
        </span>
        {isRefetching ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : null}
      </p>

      {hasRestaurants ? (
        <section>
          <SearchSectionHeader
            title="Restaurants"
            count={results.length}
            icon={<Store className="h-4 w-4 text-primary" />}
          />
          <div className={RESTAURANT_CARD_GRID_CLASS}>
            {results.map((restaurant) => (
              <RestaurantCard key={getRestaurantCardKey(restaurant)} restaurant={restaurant} />
            ))}
          </div>
        </section>
      ) : null}

      {hasDishes ? (
        <section>
          <SearchSectionHeader
            title="Dishes"
            count={filteredDishes.length}
            icon={<UtensilsCrossed className="h-4 w-4 text-primary" />}
          />

          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            <FilterChip active={foodFilter === "all"} onClick={() => setFoodFilter("all")}>
              All
            </FilterChip>
            <FilterChip active={foodFilter === "veg"} onClick={() => setFoodFilter("veg")}>
              Pure Veg
            </FilterChip>
            <FilterChip active={foodFilter === "non_veg"} onClick={() => setFoodFilter("non_veg")}>
              Non-veg
            </FilterChip>
            <span className="mx-1 w-px shrink-0 self-stretch bg-border" aria-hidden />
            <FilterChip active={dishSort === "relevance"} onClick={() => setDishSort("relevance")}>
              Relevance
            </FilterChip>
            <FilterChip active={dishSort === "price_asc"} onClick={() => setDishSort("price_asc")}>
              <span className="inline-flex items-center gap-1">
                <ArrowUpWideNarrow className="h-3 w-3" aria-hidden />
                {DISH_SORT_CHIP_LABELS.price_asc}
              </span>
            </FilterChip>
            <FilterChip active={dishSort === "price_desc"} onClick={() => setDishSort("price_desc")}>
              <span className="inline-flex items-center gap-1">
                <ArrowDownWideNarrow className="h-3 w-3" aria-hidden />
                {DISH_SORT_CHIP_LABELS.price_desc}
              </span>
            </FilterChip>
            <FilterChip active={dishSort === "rating_desc"} onClick={() => setDishSort("rating_desc")}>
              <span className="inline-flex items-center gap-1">
                <Star className="h-3 w-3" /> Rating
              </span>
            </FilterChip>
          </div>

          {hasFilteredDishes ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDishes.map((dish) => (
                <DishSearchCard
                  key={`${dish.id}-${dish.branch_id}`}
                  dish={dish}
                  quantity={getDishQuantity(dish.id)}
                  isLoading={dishActionLoadingId === dish.id}
                  onAdd={() => onDishAdd(dish)}
                  onIncrease={() => onDishIncrease(dish)}
                  onDecrease={() => onDishDecrease(dish)}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              No dishes match the selected filters{dishFiltersActive ? "" : ""}. Try changing veg/sort options.
            </p>
          )}
        </section>
      ) : null}

      {!loading && showDishes && hasRestaurants && !hasDishes ? (
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          No matching dishes — try searching by dish name or browse restaurants above.
        </p>
      ) : null}

      {!loading && !hasRestaurants && hasDishes ? (
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          No matching restaurants — here are dishes that match your search.
        </p>
      ) : null}
    </div>
  );
};

export default SearchResults;
