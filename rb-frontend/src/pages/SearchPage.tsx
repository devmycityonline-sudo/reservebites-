import { useEffect, useMemo, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import SearchResults from "@/components/search/SearchResults";
import { Search as SearchIcon, TrendingUp, Clock, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { publicApi } from "@/services/customerApi";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";

const MIN_SEARCH_LENGTH = 2;
const DEBOUNCE_MS = 400;

const recentSearches = ["Biryani", "Pizza", "Chinese near me", "Burger"];
const popularNearYou = ["Butter Chicken", "Masala Dosa", "Paneer Tikka", "Pasta"];
const exploreCuisines = [
  "Biryani",
  "Chinese",
  "Continental",
  "Fast Food",
  "Italian",
  "North Indian",
  "gujarati",
  "indian",
];

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
}

const SearchPage = () => {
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

  const debouncedInput = useDebouncedValue(inputValue.trim(), DEBOUNCE_MS);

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

  // Sync from URL when header live-search navigates here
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
    }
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

        <div className="space-y-8">
          <div>
            <h3 className="font-heading font-semibold flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4" /> Recent Searches
            </h3>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((term) => (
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

          <div>
            <h3 className="font-heading font-semibold flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-primary" /> Popular Near You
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

          <div>
            <h3 className="font-heading font-semibold mb-3">Explore Cuisines</h3>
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
        </div>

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
