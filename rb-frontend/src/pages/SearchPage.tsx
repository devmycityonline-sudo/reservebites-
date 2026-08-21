import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import SearchResults from "@/components/search/SearchResults";
import CartSwitchRestaurantDialog from "@/components/cart/CartSwitchRestaurantDialog";
import MenuItemCustomizeSheet from "@/components/menu/MenuItemCustomizeSheet";
import { useLocation2 } from "@/components/location/LocationContext";
import { Search as SearchIcon, TrendingUp, Clock, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { publicApi } from "@/services/customerApi";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useDishSearchCart } from "@/hooks/useDishSearchCart";
import {
  clearRecentSearches,
  loadRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
} from "@/lib/searchRecentHistory";
import { canonicalPopularSearchTerm } from "@/lib/popularSearchTermDisplay";
import type { MenuItemSearchResult, RestaurantCard as CustomerRestaurantCard } from "@/types/customer";

const MIN_SEARCH_LENGTH = 2;
const DEBOUNCE_MS = 300;

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
}

const SearchPage = () => {
  const { location } = useLocation2();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialCuisine = searchParams.get("cuisine");
  const [inputValue, setInputValue] = useState(initialQuery);
  const [committedQuery, setCommittedQuery] = useState(
    initialQuery.length >= MIN_SEARCH_LENGTH ? initialQuery : "",
  );
  const [activeCuisine, setActiveCuisine] = useState<string | null>(initialCuisine);
  const [results, setResults] = useState<CustomerRestaurantCard[]>([]);
  const [dishResults, setDishResults] = useState<MenuItemSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [chipFocusIndex, setChipFocusIndex] = useState(-1);
  const [dishFoodFilter, setDishFoodFilter] = useState<"all" | "veg" | "non_veg">("all");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const chipButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const debouncedInput = useDebouncedValue(inputValue.trim(), DEBOUNCE_MS);
  const city = location?.city?.trim() || undefined;

  useEffect(() => {
    if (activeCuisine) return;

    if (!debouncedInput) {
      setCommittedQuery("");
      setSearchParams({}, { replace: true });
      return;
    }

    if (debouncedInput.length >= MIN_SEARCH_LENGTH) {
      setCommittedQuery(debouncedInput);
      setSearchParams({ q: debouncedInput }, { replace: true });
    } else {
      setCommittedQuery("");
    }
  }, [activeCuisine, debouncedInput, setSearchParams]);

  useEffect(() => {
    const urlQuery = searchParams.get("q") ?? "";
    const urlCuisine = searchParams.get("cuisine");

    if (urlCuisine) {
      setActiveCuisine(urlCuisine);
      setInputValue("");
      setCommittedQuery("");
      return;
    }

    setActiveCuisine(null);

    if (urlQuery !== committedQuery) {
      setInputValue(urlQuery);
      setCommittedQuery(urlQuery.length >= MIN_SEARCH_LENGTH ? urlQuery : "");
    }
  }, [searchParams, committedQuery]);

  useEffect(() => {
    if (committedQuery.length < MIN_SEARCH_LENGTH) return;
    setRecentSearches(recordRecentSearch(committedQuery));
  }, [committedQuery]);

  const fetchParams = useMemo(() => {
    const coords =
      location?.lat != null && location?.lng != null
        ? { lat: location.lat, lng: location.lng }
        : {};
    const pureVeg = dishFoodFilter === "veg" ? { pure_veg: true as const } : {};
    if (activeCuisine) {
      return { cuisine: activeCuisine, page_size: 50, ...coords, ...pureVeg };
    }
    if (committedQuery.length >= MIN_SEARCH_LENGTH) {
      return { search: committedQuery, page_size: 50, ...coords, ...pureVeg };
    }
    return null;
  }, [activeCuisine, committedQuery, location?.lat, location?.lng, dishFoodFilter]);

  const resultsLabel = activeCuisine ?? committedQuery;
  const showResults = Boolean(fetchParams);
  const showDishResults = Boolean(committedQuery.length >= MIN_SEARCH_LENGTH && !activeCuisine);

  const suggestionsQuery = useQuery({
    queryKey: ["search-suggestions", city ?? ""],
    queryFn: ({ signal }) => publicApi.getSearchSuggestions(city, signal),
    enabled: !showResults,
    staleTime: 5 * 60 * 1000,
  });

  const popularNearYou = suggestionsQuery.data?.popular_near_you ?? [];
  const exploreCuisines = suggestionsQuery.data?.explore_cuisines ?? [];

  const {
    getQuantity,
    addDish,
    increaseDish,
    decreaseDish,
    actionLoadingId,
    customizeItem,
    customizeOpen,
    setCustomizeOpen,
    confirmCustomize,
    customizeBranchId,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
    serviceType,
  } = useDishSearchCart();

  useEffect(() => {
    if (!fetchParams) {
      setResults([]);
      setDishResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    const restaurantsPromise = publicApi.getPublicRestaurants(fetchParams, controller.signal);
    const dishesPromise = showDishResults
      ? publicApi.searchMenuItems(
          {
            q: committedQuery,
            city,
            limit: 20,
            ...(dishFoodFilter === "veg" ? { pure_veg: true } : {}),
          },
          controller.signal,
        )
      : Promise.resolve({ results: [], total: 0, q: committedQuery });

    Promise.all([restaurantsPromise, dishesPromise])
      .then(([restaurantRes, dishRes]) => {
        if (controller.signal.aborted) return;
        setResults(restaurantRes.data);
        setDishResults(dishRes.results);
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setResults([]);
        setDishResults([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fetchParams, committedQuery, city, showDishResults, dishFoodFilter]);

  const applyTextSearch = (nextQuery: string) => {
    const trimmed = nextQuery.trim();
    setActiveCuisine(null);
    setInputValue(trimmed);
    setCommittedQuery(trimmed.length >= MIN_SEARCH_LENGTH ? trimmed : "");
    if (trimmed.length >= MIN_SEARCH_LENGTH) {
      setSearchParams({ q: trimmed });
      setRecentSearches(recordRecentSearch(trimmed));
    } else {
      setSearchParams({});
    }
  };

  const applyCuisineFilter = (cuisine: string) => {
    setActiveCuisine(cuisine);
    setInputValue("");
    setCommittedQuery("");
    setSearchParams({ cuisine });
  };

  const clearSearch = () => {
    setActiveCuisine(null);
    setInputValue("");
    setCommittedQuery("");
    setResults([]);
    setDishResults([]);
    setLoading(false);
    setSearchParams({});
  };

  const handleInputChange = (value: string) => {
    setActiveCuisine(null);
    setInputValue(value);
    if (!value.trim()) {
      setCommittedQuery("");
      setResults([]);
      setDishResults([]);
      setLoading(false);
      setSearchParams({});
    }
  };

  const handleRemoveRecent = (term: string) => {
    setRecentSearches(removeRecentSearch(term));
  };

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  const quickSelectChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onSelect: () => void }> = [];
    recentSearches.forEach((term) => {
      chips.push({ key: `recent-${term}`, label: term, onSelect: () => applyTextSearch(term) });
    });
    popularNearYou.forEach((term) => {
      const label = canonicalPopularSearchTerm(term);
      chips.push({ key: `popular-${label}`, label, onSelect: () => applyTextSearch(label) });
    });
    exploreCuisines.forEach((cuisine) => {
      chips.push({ key: `cuisine-${cuisine}`, label: cuisine, onSelect: () => applyCuisineFilter(cuisine) });
    });
    return chips;
  }, [recentSearches, popularNearYou, exploreCuisines]);

  useEffect(() => {
    chipButtonRefs.current = chipButtonRefs.current.slice(0, quickSelectChips.length);
  }, [quickSelectChips.length]);

  useEffect(() => {
    if (chipFocusIndex < 0) return;
    chipButtonRefs.current[chipFocusIndex]?.focus();
  }, [chipFocusIndex]);

  useEffect(() => {
    if (showResults) setChipFocusIndex(-1);
  }, [showResults]);

  const registerChipRef = (index: number) => (node: HTMLButtonElement | null) => {
    chipButtonRefs.current[index] = node;
  };

  let chipIndex = 0;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      clearSearch();
      searchInputRef.current?.focus();
      return;
    }

    if (!showResults && quickSelectChips.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setChipFocusIndex(0);
        return;
      }
    }

    if (event.key !== "Enter") return;
    event.preventDefault();

    const trimmed = inputValue.trim();
    setActiveCuisine(null);

    if (!trimmed) {
      clearSearch();
      return;
    }

    if (trimmed.length >= MIN_SEARCH_LENGTH) {
      setCommittedQuery(trimmed);
      setSearchParams({ q: trimmed });
      setRecentSearches(recordRecentSearch(trimmed));
    }
  };

  const handleChipKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
    onSelect: () => void,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setChipFocusIndex(-1);
      searchInputRef.current?.focus();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = Math.min(index + 1, quickSelectChips.length - 1);
      setChipFocusIndex(next);
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      if (index === 0) {
        setChipFocusIndex(-1);
        searchInputRef.current?.focus();
        return;
      }
      setChipFocusIndex(index - 1);
    }
  };

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <div className="relative mb-6">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <input
            ref={searchInputRef}
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search for restaurants, cuisines, dishes..."
            className="w-full h-12 pl-12 pr-10 rounded-xl bg-card border text-base focus:outline-none focus:ring-2 focus:ring-primary/30"
            autoFocus
            aria-label="Search restaurants and dishes"
          />
          {(inputValue || activeCuisine) && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!showResults ? (
          <div className="space-y-8">
            {recentSearches.length > 0 ? (
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-heading font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4" /> Recent Searches
                  </h3>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => {
                    const currentIndex = chipIndex;
                    chipIndex += 1;
                    return (
                    <span key={term} className="inline-flex items-center gap-1 rounded-full bg-accent pl-4 pr-1 py-1">
                      <button
                        type="button"
                        ref={registerChipRef(currentIndex)}
                        onClick={() => applyTextSearch(term)}
                        onKeyDown={(e) => handleChipKeyDown(e, currentIndex, () => applyTextSearch(term))}
                        className="text-sm font-medium text-accent-foreground hover:text-primary"
                      >
                        {term}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveRecent(term)}
                        className="rounded-full p-1 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                        aria-label={`Remove ${term} from recent searches`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {popularNearYou.length > 0 ? (
              <div>
                <h3 className="font-heading font-semibold flex items-center gap-2 mb-3">
                  <TrendingUp className="h-4 w-4 text-primary" /> Popular Near You
                  {city ? (
                    <span className="text-xs font-normal text-muted-foreground">in {city}</span>
                  ) : null}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {popularNearYou.map((term) => {
                    const displayTerm = canonicalPopularSearchTerm(term);
                    const currentIndex = chipIndex;
                    chipIndex += 1;
                    return (
                    <button
                      key={displayTerm}
                      type="button"
                      ref={registerChipRef(currentIndex)}
                      onClick={() => applyTextSearch(displayTerm)}
                      onKeyDown={(e) => handleChipKeyDown(e, currentIndex, () => applyTextSearch(displayTerm))}
                      className="px-4 py-2 rounded-full bg-accent text-accent-foreground text-sm font-medium hover:bg-primary/10 transition-colors"
                    >
                      {displayTerm}
                    </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {exploreCuisines.length > 0 ? (
              <div>
                <h3 className="font-heading font-semibold mb-3">
                  Explore Cuisines
                  {city ? (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">in {city}</span>
                  ) : null}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {exploreCuisines.map((cuisine) => {
                    const currentIndex = chipIndex;
                    chipIndex += 1;
                    return (
                    <button
                      key={cuisine}
                      type="button"
                      ref={registerChipRef(currentIndex)}
                      onClick={() => applyCuisineFilter(cuisine)}
                      onKeyDown={(e) => handleChipKeyDown(e, currentIndex, () => applyCuisineFilter(cuisine))}
                      className={`px-3 py-1.5 rounded-full border text-sm font-medium transition-colors ${
                        activeCuisine?.toLowerCase() === cuisine.toLowerCase()
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card hover:border-primary/30"
                      }`}
                    >
                      {cuisine}
                    </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <SearchResults
          visible={showResults}
          loading={loading}
          isRefetching={loading && (results.length > 0 || dishResults.length > 0)}
          results={results}
          dishResults={dishResults}
          queryLabel={resultsLabel}
          showDishes={showDishResults}
          cuisineSuggestions={exploreCuisines}
          onCuisineSuggestion={applyCuisineFilter}
          foodFilter={dishFoodFilter}
          onFoodFilterChange={setDishFoodFilter}
          getDishQuantity={getQuantity}
          onDishAdd={addDish}
          onDishIncrease={increaseDish}
          onDishDecrease={decreaseDish}
          dishActionLoadingId={actionLoadingId}
        />

        <CartSwitchRestaurantDialog
          open={switchDialogOpen}
          currentRestaurantName={switchDialogCurrentName}
          targetRestaurantName={switchDialogTargetName}
          onConfirm={() => void confirmSwitchRestaurant()}
          onCancel={cancelSwitchRestaurant}
        />

        <MenuItemCustomizeSheet
          item={customizeItem}
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
          branchId={customizeBranchId}
          serviceType={serviceType}
          onConfirm={confirmCustomize}
          confirmLabel="Add to cart"
        />
      </PageContainer>
    </AppLayout>
  );
};

export default SearchPage;
