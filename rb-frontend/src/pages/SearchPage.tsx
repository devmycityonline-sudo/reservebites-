import { useEffect, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { Search as SearchIcon, TrendingUp, Clock, X } from "lucide-react";
import { restaurants, cuisines } from "@/data/mockData";
import RestaurantCard from "@/components/home/RestaurantCard";
import { useSearchParams } from "react-router-dom";

const recentSearches = ["Biryani", "Pizza", "Chinese near me", "Burger"];
const popularNearYou = ["Butter Chicken", "Masala Dosa", "Paneer Tikka", "Pasta"];

const SearchPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");

  useEffect(() => {
    const urlQuery = searchParams.get("q") ?? "";
    if (urlQuery !== query) {
      setQuery(urlQuery);
    }
  }, [query, searchParams]);

  const applyQuery = (nextQuery: string) => {
    setQuery(nextQuery);
    if (nextQuery.trim().length > 0) {
      setSearchParams({ q: nextQuery });
    } else {
      setSearchParams({});
    }
  };

  const filtered = query.length > 0
    ? restaurants.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()) || r.cuisine.some((c) => c.toLowerCase().includes(query.toLowerCase())))
    : [];

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <div className="relative mb-6">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => applyQuery(e.target.value)}
            placeholder="Search for restaurants, cuisines, dishes..."
            className="w-full h-12 pl-12 pr-10 rounded-xl bg-card border text-base focus:outline-none focus:ring-2 focus:ring-primary/30"
            autoFocus
          />
          {query && (
            <button onClick={() => applyQuery("")} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {query.length === 0 ? (
          <div className="space-y-8">
            <div>
              <h3 className="font-heading font-semibold flex items-center gap-2 mb-3"><Clock className="h-4 w-4" /> Recent Searches</h3>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((s) => (
                  <button key={s} onClick={() => applyQuery(s)} className="px-4 py-2 rounded-full bg-accent text-accent-foreground text-sm font-medium hover:bg-primary/10 transition-colors">{s}</button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-heading font-semibold flex items-center gap-2 mb-3"><TrendingUp className="h-4 w-4 text-primary" /> Popular Near You</h3>
              <div className="flex flex-wrap gap-2">
                {popularNearYou.map((s) => (
                  <button key={s} onClick={() => applyQuery(s)} className="px-4 py-2 rounded-full bg-accent text-accent-foreground text-sm font-medium hover:bg-primary/10 transition-colors">{s}</button>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-heading font-semibold mb-3">Explore Cuisines</h3>
              <div className="flex flex-wrap gap-2">
                {cuisines.map((c) => (
                  <button key={c} onClick={() => applyQuery(c)} className="px-3 py-1.5 rounded-full bg-card border text-sm font-medium hover:border-primary/30 transition-colors">{c}</button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm text-muted-foreground mb-4">{filtered.length} results for "{query}"</p>
            {filtered.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filtered.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}
              </div>
            ) : (
              <div className="text-center py-16">
                <p className="text-4xl mb-3">🔍</p>
                <p className="text-muted-foreground">No restaurants found for "{query}"</p>
              </div>
            )}
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default SearchPage;
