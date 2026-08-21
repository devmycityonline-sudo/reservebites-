import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import { CityFilterHint } from "@/components/location/CityFilterHint";
import { useLocation2 } from "@/components/location/LocationContext";
import RestaurantCard, {
  RestaurantCardSkeleton,
  RESTAURANT_CARD_GRID_CLASS,
} from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import { filterRestaurantsForDineCollection } from "@/lib/dineInCollectionFilters";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { cn } from "@/lib/utils";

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

const heroOverlay =
  "linear-gradient(105deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.42) 42%, rgba(0,0,0,0.12) 72%, transparent 100%)";

const textItem = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
  },
};

const DineCollection = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { collectionId = "" } = useParams();
  const { location } = useLocation2();
  const city = location?.city;
  const coords = useMemo(
    () =>
      location?.lat != null && location?.lng != null
        ? { lat: location.lat, lng: location.lng }
        : undefined,
    [location?.lat, location?.lng],
  );
  const { restaurants, loading, cityFilterUnconfirmed } = useServiceRestaurants(
    "dine_in",
    city,
    coords,
  );
  const restaurantGridPageSize = useRestaurantGridPageSize(2);
  const [restaurantVisibleCount, setRestaurantVisibleCount] = useState(restaurantGridPageSize);

  const meta = collectionMeta[collectionId] ?? {
    title: "Dine Out Collection",
    subtitle: "Discover restaurants from this curated collection.",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop",
  };

  const filteredRestaurants = useMemo(
    () => filterRestaurantsForDineCollection(restaurants, collectionId),
    [restaurants, collectionId],
  );

  useEffect(() => {
    setRestaurantVisibleCount(restaurantGridPageSize);
  }, [collectionId, restaurants, restaurantGridPageSize]);

  const visibleRestaurants = filteredRestaurants.slice(0, restaurantVisibleCount);
  const hasMoreRestaurants = restaurantVisibleCount < filteredRestaurants.length;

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

        <section className="relative mx-4 mt-3 h-[180px] overflow-hidden rounded-2xl sm:h-[200px] md:mx-6 md:mt-4 md:h-[240px] md:rounded-3xl lg:mx-8 lg:h-[260px] xl:mx-10">
          <img
            src={meta.image}
            alt={meta.title}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0" style={{ background: heroOverlay }} />
          <div className="relative z-10 flex h-full flex-col justify-center px-5 py-5 sm:px-6 md:px-10 md:py-6">
            {reduceMotion ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                  ReserveBites Dine Out
                </p>
                <h2 className="mt-1.5 max-w-lg font-heading text-xl font-bold leading-tight text-white sm:text-2xl md:text-3xl">
                  {meta.title}
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/85 sm:text-sm">
                  {meta.subtitle}
                </p>
              </div>
            ) : (
              <motion.div
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: 0.1 } },
                }}
              >
                <motion.p
                  variants={textItem}
                  className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75"
                >
                  ReserveBites Dine Out
                </motion.p>
                <motion.h2
                  variants={textItem}
                  className="mt-1.5 max-w-lg font-heading text-xl font-bold leading-tight text-white sm:text-2xl md:text-3xl"
                >
                  {meta.title}
                </motion.h2>
                <motion.p
                  variants={textItem}
                  className="mt-1.5 max-w-md text-xs leading-relaxed text-white/85 sm:text-sm"
                >
                  {meta.subtitle}
                </motion.p>
              </motion.div>
            )}
          </div>
        </section>

        <section className="container mx-auto mt-4 max-w-7xl px-4 md:mt-5">
          <CityFilterHint show={cityFilterUnconfirmed} className="mb-4" />
          {loading ? (
            <div className={RESTAURANT_CARD_GRID_CLASS}>
              {Array.from({ length: restaurantGridPageSize }).map((_, index) => (
                <RestaurantCardSkeleton key={index} />
              ))}
            </div>
          ) : filteredRestaurants.length === 0 ? (
            <div className="rounded-2xl border bg-white px-6 py-16 text-center shadow-sm">
              <p className="font-heading text-base font-semibold text-gray-900">No restaurants here yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try another collection or browse all dine-out restaurants.
              </p>
              <Button
                type="button"
                className="mt-4 bg-[#f05a28] text-white hover:bg-[#d94f21]"
                onClick={() => navigate("/dine-in")}
              >
                Back to Dine In
              </Button>
            </div>
          ) : (
            <>
              <h3 className="mb-3 text-base font-semibold text-gray-900">
                {filteredRestaurants.length} Restaurant{filteredRestaurants.length === 1 ? "" : "s"}
                {city ? ` in ${city}` : ""}
              </h3>
              <div className={RESTAURANT_CARD_GRID_CLASS}>
                {visibleRestaurants.map((restaurant) => (
                  <button
                    key={`${restaurant.id}-${restaurant.branch_id}`}
                    type="button"
                    onClick={() =>
                      navigate(
                        getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, {
                          mode: "dine-in",
                        }),
                      )
                    }
                    className={cn(
                      "h-full text-left transition-[transform,box-shadow] duration-200 ease-out",
                      "hover:-translate-y-1",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                      "focus-visible:-translate-y-1",
                      "[&_a]:pointer-events-none [&_button]:pointer-events-auto",
                    )}
                  >
                    <RestaurantCard restaurant={restaurant} />
                  </button>
                ))}
              </div>
              {hasMoreRestaurants ? (
                <div className="mt-8 flex justify-center pb-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setRestaurantVisibleCount((prev) =>
                        Math.min(prev + restaurantGridPageSize, filteredRestaurants.length),
                      )
                    }
                    className="rounded-full border-brand-orange/40 px-6 text-brand-deep hover:bg-brand-soft"
                  >
                    View more
                    <ChevronDown className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </AppLayout>
  );
};

export default DineCollection;
