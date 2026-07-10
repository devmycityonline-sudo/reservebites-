import { useMemo } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { restaurantIdsWithOffers, useMarketplaceOffers } from "@/hooks/useMarketplaceOffers";
import { filterRestaurantsForDineCollection } from "@/lib/dineInCollectionFilters";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";

const collectionMeta: Record<string, { title: string; subtitle: string; image: string }> = {
  "premium-evenings": {
    title: "Premium Evenings",
    subtitle: "Curated fine-dine destinations for elevated dinner plans.",
    image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=1400&q=80&auto=format&fit=crop",
  },
  "family-favorites": {
    title: "Family Favorites",
    subtitle: "Comfort dining spots suitable for every age group.",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop",
  },
  "rooftop-vibes": {
    title: "Rooftop Vibes",
    subtitle: "Scenic rooftop restaurants with ambience and views.",
    image: "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=1400&q=80&auto=format&fit=crop",
  },
  "luxury-table": {
    title: "Luxury Table Bookings",
    subtitle: "Premium dining experiences for special occasions.",
    image: "https://images.unsplash.com/photo-1559339352-11d035aa65de?w=1400&q=80&auto=format&fit=crop",
  },
  "best-deals": {
    title: "Best Dining Deals",
    subtitle: "Top restaurants with active dine-out offers.",
    image: "https://images.unsplash.com/photo-1466978913421-dad2ebd01d17?w=1400&q=80&auto=format&fit=crop",
  },
  "open-now": {
    title: "Open Right Now",
    subtitle: "Restaurants currently open for dine-out.",
    image: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=1400&q=80&auto=format&fit=crop",
  },
};

const DineCollection = () => {
  const navigate = useNavigate();
  const { collectionId = "" } = useParams();
  const { restaurants, loading } = useServiceRestaurants("dine_in");
  const { offers } = useMarketplaceOffers("dine_in");

  const offerIds = useMemo(() => restaurantIdsWithOffers(offers), [offers]);

  const meta = collectionMeta[collectionId] ?? {
    title: "Dine Out Collection",
    subtitle: "Discover restaurants from this curated collection.",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop",
  };

  const filteredRestaurants = useMemo(
    () => filterRestaurantsForDineCollection(restaurants, collectionId, { offerRestaurantIds: offerIds }),
    [restaurants, collectionId, offerIds],
  );

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f8f8f8] pb-10">
        <div className="sticky top-16 z-30 border-b bg-white/95 backdrop-blur">
          <div className="container relative mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="absolute left-1/2 -translate-x-1/2 text-lg font-bold">{meta.title}</h1>
            <div className="w-9" />
          </div>
        </div>

        <section className="mx-4 mt-5 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm">
          <div className="relative h-44 w-full">
            <img src={meta.image} alt={meta.title} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
            <div className="absolute inset-y-0 left-0 flex max-w-md flex-col justify-center px-5 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">ReserveBites Dine Out</p>
              <h2 className="mt-2 text-2xl font-bold leading-tight">{meta.title}</h2>
              <p className="mt-2 text-sm text-white/90">{meta.subtitle}</p>
            </div>
          </div>
        </section>

        <section className="container mx-auto mt-5 max-w-7xl px-4">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading restaurants…
            </div>
          ) : filteredRestaurants.length === 0 ? (
            <div className="rounded-xl border bg-white py-16 text-center">
              <p className="text-muted-foreground">No restaurants in this collection right now.</p>
            </div>
          ) : (
            <>
              <h3 className="mb-3 text-base font-semibold text-gray-900">{filteredRestaurants.length} Restaurants</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {filteredRestaurants.map((restaurant) => (
                  <button
                    key={`${restaurant.id}-${restaurant.branch_id}`}
                    type="button"
                    onClick={() => navigate(getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, { mode: "dine-in" }))}
                    className="text-left [&_a]:pointer-events-none [&_button]:pointer-events-auto"
                  >
                    <RestaurantCard restaurant={restaurant} />
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </AppLayout>
  );
};

export default DineCollection;
