import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import SearchResults from "@/components/search/SearchResults";
import { useLocation2 } from "@/components/location/LocationContext";
import { Search as SearchIcon, TrendingUp, Clock, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { publicApi } from "@/services/customerApi";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  clearRecentSearches,
  loadRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
} from "@/lib/searchRecentHistory";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";

const MIN_SEARCH_LENGTH = 2;
const DEBOUNCE_MS = 400;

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
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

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
    if (activeCuisine) {
      return { cuisine: activeCuisine, page_size: 50 };
    }
    if (committedQuery.length >= MIN_SEARCH_LENGTH) {
      return { search: committedQuery, page_size: 50 };
    }
    return null;
  }, [activeCuisine, committedQuery]);

  const resultsLabel = activeCuisine ?? committedQuery;
  const showResults = Boolean(fetchParams);

  const suggestionsQuery = useQuery({
    queryKey: ["search-suggestions", city ?? ""],
    queryFn: ({ signal }) => publicApi.getSearchSuggestions(city, signal),
    enabled: !showResults,
    staleTime: 5 * 60 * 1000,
  });

  const popularNearYou = suggestionsQuery.data?.popular_near_you ?? [];
  const exploreCuisines = suggestionsQuery.data?.explore_cuisines ?? [];

  useEffect(() => {
    if (!fetchParams) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    publicApi
      .getPublicRestaurants(fetchParams, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setResults(res.data);
        }
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setResults([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fetchParams]);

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
    setLoading(false);
    setSearchParams({});
  };

  const handleInputChange = (value: string) => {
    setActiveCuisine(null);
    setInputValue(value);
    if (!value.trim()) {
      setCommittedQuery("");
      setResults([]);
      setLoading(false);
      setSearchParams({});
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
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

  const handleRemoveRecent = (term: string) => {
    setRecentSearches(removeRecentSearch(term));
  };

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <div className="relative mb-6">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search for restaurants, cuisines, dishes..."
            className="w-full h-12 pl-12 pr-10 rounded-xl bg-card border text-base focus:outline-none focus:ring-2 focus:ring-primary/30"
            autoFocus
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
                  {recentSearches.map((term) => (
                    <span key={term} className="inline-flex items-center gap-1 rounded-full bg-accent pl-4 pr-1 py-1">
                      <button
                        type="button"
                        onClick={() => applyTextSearch(term)}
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
                  ))}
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
                  {popularNearYou.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => applyTextSearch(term)}
                      className="px-4 py-2 rounded-full bg-accent text-accent-foreground text-sm font-medium hover:bg-primary/10 transition-colors"
                    >
                      {term}
                    </button>
                  ))}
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
                  {exploreCuisines.map((cuisine) => (
                    <button
                      key={cuisine}
                      type="button"
                      onClick={() => applyCuisineFilter(cuisine)}
                      className={`px-3 py-1.5 rounded-full border text-sm font-medium transition-colors ${
                        activeCuisine?.toLowerCase() === cuisine.toLowerCase()
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card hover:border-primary/30"
                      }`}
                    >
                      {cuisine}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <SearchResults
          visible={showResults}
          loading={loading}
          isRefetching={loading && results.length > 0}
          results={results}
          queryLabel={resultsLabel}
        />
      </PageContainer>
    </AppLayout>
  );
};

export default SearchPage;
