import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  ChevronDown,
  Clock3,
  CalendarDays,
  Crown,
  Gift,
  Heart,
  ListFilter,
  PawPrint,
  Percent,
  Sparkles,
  ScanLine,
  Trees,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import dineOutImage from "@/assets/dine_out.png";
import AppLayout from "@/components/layout/AppLayout";
import MobileAppOnlyModal from "@/components/dine-in/MobileAppOnlyModal";
import RestaurantCard, {
  RestaurantCardSkeleton,
  RESTAURANT_CARD_GRID_CLASS,
  RESTAURANT_CARD_MEDIA_CLASS,
} from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import { useRestaurantGridPageSize } from "@/hooks/useRestaurantGridPageSize";
import {
  buildBranchOfferCodeMap,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import { getRestaurantCuisines } from "@/lib/serviceRestaurantFilters";
import { getRestaurantCardKey, getRestaurantBranchLabel, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage, RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary, restaurantRatingValue } from "@/lib/restaurantRating";
import type { RestaurantCard } from "@/types/customer";

const dishImageFallbacks = [
  "https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=800&q=80&auto=format&fit=crop",
];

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

type VibeId = "all" | "romantic" | "family" | "business" | "celebration" | "outdoor" | "luxury" | "birthday";
type SortBy = "popularity" | "rating_desc" | "cost_asc" | "cost_desc" | "distance";
type CostRange = "any" | "lt500" | "500to900" | "gt900";
type FilterSection = "sort" | "vibes" | "cuisines" | "rating" | "cost" | "more";
type MoreFilterKey = "offersOnly" | "outdoorSeating" | "openNow" | "petFriendly";

type DineFilters = {
  sortBy: SortBy;
  cuisines: string[];
  ratingMin: number | null;
  costRange: CostRange;
  offersOnly: boolean;
  outdoorSeating: boolean;
  openNow: boolean;
  petFriendly: boolean;
};

const vibePills: Array<{
  id: VibeId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "romantic", label: "Romantic", icon: Heart },
  { id: "family", label: "Family", icon: Users },
  { id: "business", label: "Business", icon: BriefcaseBusiness },
  { id: "celebration", label: "Celebration", icon: Sparkles },
  { id: "outdoor", label: "Outdoor", icon: Trees },
  { id: "luxury", label: "Luxury", icon: Crown },
  { id: "birthday", label: "Birthday", icon: Gift },
];

const defaultFilters: DineFilters = {
  sortBy: "popularity",
  cuisines: [],
  ratingMin: null,
  costRange: "any",
  offersOnly: false,
  outdoorSeating: false,
  openNow: false,
  petFriendly: false,
};

const getDishImage = (imageUrl: string | undefined, index: number) => {
  if (imageUrl && imageUrl.includes("images.unsplash.com")) {
    return imageUrl;
  }
  return dishImageFallbacks[index % dishImageFallbacks.length];
};

const DineIn = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { restaurants: dineInRestaurants, loading } = useServiceRestaurants("dine_in");
  const { offers: marketplaceOffers } = useMarketplaceOffers("dine_in");
  const [activeVibe, setActiveVibe] = useState<VibeId>("all");
  const [draftVibe, setDraftVibe] = useState<VibeId>("all");
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
  const [activeFilterSection, setActiveFilterSection] = useState<FilterSection>("sort");
  const [appliedFilters, setAppliedFilters] = useState<DineFilters>(defaultFilters);
  const [draftFilters, setDraftFilters] = useState<DineFilters>(defaultFilters);
  const [showAllCollections, setShowAllCollections] = useState(false);
  const restaurantGridPageSize = useRestaurantGridPageSize(2);
  const [restaurantVisibleCount, setRestaurantVisibleCount] = useState(restaurantGridPageSize);

  const dineInRestaurantsList = dineInRestaurants;

  const offers = useMemo(() => {
    const restaurantIds = new Set(dineInRestaurantsList.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, dineInRestaurantsList]);

  const offerCodeMap = useMemo(() => buildBranchOfferCodeMap(offers), [offers]);

  const availableCuisines = useMemo(
    () => getRestaurantCuisines(dineInRestaurantsList),
    [dineInRestaurantsList],
  );

  const appliedFilterCount = useMemo(() => {
    let count = 0;
    if (activeVibe !== "all") count += 1;
    if (appliedFilters.sortBy !== defaultFilters.sortBy) count += 1;
    if (appliedFilters.cuisines.length > 0) count += 1;
    if (appliedFilters.ratingMin !== null) count += 1;
    if (appliedFilters.costRange !== "any") count += 1;
    if (appliedFilters.offersOnly) count += 1;
    if (appliedFilters.outdoorSeating) count += 1;
    if (appliedFilters.openNow) count += 1;
    if (appliedFilters.petFriendly) count += 1;
    return count;
  }, [activeVibe, appliedFilters]);

  const openFilters = () => {
    setDraftFilters(appliedFilters);
    setDraftVibe(activeVibe);
    setIsFilterDialogOpen(true);
  };

  const openSortFilters = () => {
    setDraftFilters(appliedFilters);
    setDraftVibe(activeVibe);
    setActiveFilterSection("sort");
    setIsFilterDialogOpen(true);
  };

  const clearAllFilters = () => {
    setAppliedFilters(defaultFilters);
    setDraftFilters(defaultFilters);
    setActiveVibe("all");
    setDraftVibe("all");
  };

  const applyFilters = () => {
    setAppliedFilters(draftFilters);
    setActiveVibe(draftVibe);
    setIsFilterDialogOpen(false);
  };

  const toggleDraftMoreFilter = (key: MoreFilterKey) => {
    setDraftFilters((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleAdvanceBooking = () => {
    setIsAdvanceDialogOpen(true);
  };

  const [isAdvanceDialogOpen, setIsAdvanceDialogOpen] = useState(false);

  const handleSelectForReserve = (restaurant: RestaurantCard) => {
    setIsAdvanceDialogOpen(false);
    navigate(`${getRestaurantDetailPath(restaurant.slug, restaurant.branch_id)}&mode=dine-in`);
  };

  const [advanceQuery, setAdvanceQuery] = useState("");
  const advanceFiltered = dineInRestaurantsList.filter((restaurant) => {
    const q = advanceQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      restaurant.name.toLowerCase().includes(q) ||
      restaurant.cuisine_types.join(", ").toLowerCase().includes(q) ||
      getRestaurantBranchLabel(restaurant).toLowerCase().includes(q)
    );
  });

  const handleBookNow = () => {
    setIsMobileAppModalOpen(true);
  };

  const handleScanQrMenu = () => {
    setIsMobileAppModalOpen(true);
  };

  const [isMobileAppModalOpen, setIsMobileAppModalOpen] = useState(false);

  const filteredRestaurants = useMemo(() => {
    const base = dineInRestaurantsList.filter((restaurant) => {
      const cuisinePass =
        appliedFilters.cuisines.length === 0 ||
        appliedFilters.cuisines.some((selectedCuisine) => restaurant.cuisine_types.includes(selectedCuisine));

      const ratingPass =
        appliedFilters.ratingMin === null ||
        restaurantRatingValue(restaurant.avg_rating) >= appliedFilters.ratingMin;

      const cost = restaurant.avg_cost_for_two ?? 0;
      const costPass = (() => {
        switch (appliedFilters.costRange) {
          case "lt500":
            return cost < 500;
          case "500to900":
            return cost >= 500 && cost <= 900;
          case "gt900":
            return cost > 900;
          default:
            return true;
        }
      })();

      const offersPass = !appliedFilters.offersOnly || Boolean(restaurant.offer_badge);

      const outdoorPass =
        !appliedFilters.outdoorSeating ||
        /outdoor|rooftop|patio/i.test(`${restaurant.branch_name} ${restaurant.name}`);
      const openNowPass = !appliedFilters.openNow || restaurant.is_open_now;

      const vibePass = (() => {
        switch (activeVibe) {
          case "romantic":
            return cost >= 700;
          case "family":
            return restaurant.cuisine_types.some((cuisine) =>
              ["North Indian", "South Indian"].some((label) => cuisine.includes(label)),
            );
          case "business":
            return cost >= 800;
          case "celebration":
            return restaurantRatingValue(restaurant.avg_rating) >= 4.4;
          case "outdoor":
            return /outdoor|rooftop|patio/i.test(restaurant.branch_name);
          case "luxury":
            return cost >= 900;
          case "birthday":
            return restaurantRatingValue(restaurant.avg_rating) >= 4.3;
          default:
            return true;
        }
      })();

      return cuisinePass && ratingPass && costPass && offersPass && outdoorPass && openNowPass && vibePass;
    });

    return [...base].sort((a, b) => {
      switch (appliedFilters.sortBy) {
        case "rating_desc":
          return restaurantRatingValue(b.avg_rating) - restaurantRatingValue(a.avg_rating);
        case "cost_asc":
          return (a.avg_cost_for_two ?? 0) - (b.avg_cost_for_two ?? 0);
        case "cost_desc":
          return (b.avg_cost_for_two ?? 0) - (a.avg_cost_for_two ?? 0);
        default:
          return restaurantRatingValue(b.avg_rating) - restaurantRatingValue(a.avg_rating);
      }
    });
  }, [activeVibe, appliedFilters, dineInRestaurantsList]);

  useEffect(() => {
    setRestaurantVisibleCount(restaurantGridPageSize);
  }, [activeVibe, appliedFilters, dineInRestaurantsList, restaurantGridPageSize]);

  const visibleRestaurants = filteredRestaurants.slice(0, restaurantVisibleCount);
  const hasMoreRestaurants = restaurantVisibleCount < filteredRestaurants.length;

  const dineCollections = useMemo(() => {
    const premiumCount = dineInRestaurantsList.filter((restaurant) => (restaurant.avg_cost_for_two ?? 0) >= 900).length;
    const familyCount = dineInRestaurantsList.filter((restaurant) =>
      restaurant.cuisine_types.some((cuisine) =>
        ["North Indian", "South Indian"].some((label) => cuisine.includes(label)),
      ),
    ).length;
    const rooftopCount = dineInRestaurantsList.filter((restaurant) =>
      /outdoor|rooftop|patio/i.test(restaurant.branch_name),
    ).length;
    const luxuryCount = dineInRestaurantsList.filter((restaurant) => (restaurant.avg_cost_for_two ?? 0) > 1000).length;
    const openNowCount = dineInRestaurantsList.filter((restaurant) => restaurant.is_open_now).length;

    const coverFor = (index: number) =>
      getRestaurantCoverImage(dineInRestaurantsList[index] ?? dineInRestaurantsList[0]);

    return [
      {
        id: "premium-evenings",
        title: "Premium Evenings",
        subtitle: `${premiumCount} curated fine-dine spots`,
        image: dineInRestaurantsList.length ? coverFor(1) : dineOutImage,
      },
      {
        id: "family-favorites",
        title: "Family Favorites",
        subtitle: `${familyCount} trusted family restaurants`,
        image: dineInRestaurantsList.length ? coverFor(0) : dineOutImage,
      },
      {
        id: "rooftop-vibes",
        title: "Rooftop Vibes",
        subtitle: `${rooftopCount} scenic rooftop experiences`,
        image: dineInRestaurantsList.length ? coverFor(2) : dineOutImage,
      },
      {
        id: "luxury-table",
        title: "Luxury Table Bookings",
        subtitle: `${luxuryCount} premium dining destinations`,
        image: dineInRestaurantsList.length ? coverFor(0) : dineOutImage,
      },
      {
        id: "open-now",
        title: "Open Right Now",
        subtitle: `${openNowCount} spots currently serving`,
        image: dineInRestaurantsList.length ? coverFor(0) : dineOutImage,
      },
      {
        id: "best-deals",
        title: "Best Dining Deals",
        subtitle: `${dineInRestaurantsList.filter((r) => Boolean(r.offer_badge)).length} spots with offers`,
        image: dineInRestaurantsList.length ? coverFor(3) : dineOutImage,
      },
    ];
  }, [dineInRestaurantsList]);

  const visibleCollections = showAllCollections
    ? dineCollections
    : dineCollections.slice(0, 5);

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#f8f8f8]">
        <div className="sticky top-16 z-40 border-b bg-white/95 shadow-sm backdrop-blur">
          <div className="container flex max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" size="icon" onClick={() => navigate(-1)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <h1 className="font-heading text-xl font-bold">Dine In</h1>
            </div>
            <button
              type="button"
              onClick={openFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f05a28]/20 bg-[#fff4ee] px-3 py-1.5 text-xs font-semibold text-[#f05a28] transition hover:bg-[#ffe8dc]"
            >
              <ListFilter className="h-3.5 w-3.5" />
              Filters
              {appliedFilterCount > 0 ? (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f05a28] px-1.5 text-[10px] font-bold text-white">
                  {appliedFilterCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <div className="container max-w-7xl px-4 pb-12 md:px-6">
          <section className="relative mt-3 h-[180px] overflow-hidden rounded-2xl sm:h-[200px] md:mt-4 md:h-[260px] md:rounded-3xl lg:h-[280px]">
            <img
              src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop"
              alt="Top dining restaurants"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0" style={{ background: heroOverlay }} />
            <div className="relative z-10 flex h-full flex-col justify-center px-5 py-5 sm:px-6 md:px-10 md:py-6">
              {reduceMotion ? (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                    ReserveBites Dine In
                  </p>
                  <h2 className="max-w-lg font-heading text-xl font-bold leading-tight text-white sm:text-2xl md:text-3xl lg:text-4xl">
                    Explore top dining restaurants near you
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/85 sm:text-sm md:text-base">
                    Book a table, scan your QR, or find the right vibe for tonight.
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
                    className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-white/75"
                  >
                    ReserveBites Dine In
                  </motion.p>
                  <motion.h2
                    variants={textItem}
                    className="max-w-lg font-heading text-xl font-bold leading-tight text-white sm:text-2xl md:text-3xl lg:text-4xl"
                  >
                    Explore top dining restaurants near you
                  </motion.h2>
                  <motion.p
                    variants={textItem}
                    className="mt-1.5 max-w-md text-xs leading-relaxed text-white/85 sm:text-sm md:text-base"
                  >
                    Book a table, scan your QR, or find the right vibe for tonight.
                  </motion.p>
                </motion.div>
              )}
            </div>
          </section>

          {/* Advance Booking restaurant selector dialog */}
          <Dialog open={isAdvanceDialogOpen} onOpenChange={setIsAdvanceDialogOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Select a restaurant for Advance Booking</DialogTitle>
              </DialogHeader>
              <div className="px-4 pb-4">
                <Input
                  placeholder="Search restaurants by name, cuisine or area"
                  value={advanceQuery}
                  onChange={(e) => setAdvanceQuery(e.target.value)}
                  className="w-full"
                />
                <p className="mt-2 text-xs text-muted-foreground">{advanceFiltered.length} results</p>
                <div className="mt-3 max-h-[60vh] grid gap-2 overflow-y-auto">
                  {advanceFiltered.map((restaurant, idx) => (
                    <button
                      key={getRestaurantCardKey(restaurant)}
                      type="button"
                      onClick={() => handleSelectForReserve(restaurant)}
                      className="flex w-full items-center gap-3 rounded-xl border border-transparent p-3 text-left transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-orange-100 hover:bg-orange-50/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2"
                    >
                      <img
                        src={getRestaurantCoverImage(restaurant) ?? getDishImage(undefined, idx)}
                        alt={restaurant.name}
                        className="h-12 w-12 rounded-lg object-cover"
                        onError={(e) => {
                          if (e.currentTarget.src !== RESTAURANT_IMAGE_FALLBACK) {
                            e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
                          }
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{restaurant.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{getRestaurantBranchLabel(restaurant)}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {restaurant.cuisine_types.join(", ")} • ₹{restaurant.avg_cost_for_two ?? "—"} for two
                          {formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count).hasReviews
                            ? ` • ${formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count).avgText}★`
                            : ""}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <section className="mt-3 md:mt-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                {
                  title: "Advance Booking",
                  description: "Reserve your table ahead of time",
                  icon: CalendarDays,
                  onClick: handleAdvanceBooking,
                  accent: "from-[#f05a28] to-[#ff8a5b]",
                },
                {
                  title: "Book Now",
                  description: "Browse restaurants and book immediately",
                  icon: Sparkles,
                  onClick: handleBookNow,
                  accent: "from-[#f05a28] to-[#e8612c]",
                },
                {
                  title: "Scan QR for Menu",
                  description: "Open the restaurant menu with a quick scan",
                  icon: ScanLine,
                  onClick: handleScanQrMenu,
                  accent: "from-[#e8612c] to-[#f05a28]",
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.title}
                    type="button"
                    onClick={action.onClick}
                    className={cn(
                      "group overflow-hidden rounded-2xl border border-white/60 bg-white p-4 text-left shadow-md",
                      "transition-[transform,box-shadow] duration-200 ease-out",
                      "hover:-translate-y-1 hover:shadow-lg",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                      "focus-visible:-translate-y-1 focus-visible:shadow-lg",
                    )}
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div
                        className={cn(
                          "inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white transition-colors duration-200",
                          action.accent,
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f05a28] text-white transition-[background-color,transform] duration-200 group-hover:bg-[#e04f20] group-focus-visible:bg-[#e04f20]">
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5" />
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-900">{action.title}</p>
                    <p className="mt-1 text-xs text-gray-500">{action.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mt-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900">Top Dine-Out Collections</p>
                <p className="text-xs text-gray-500">Tap a collection to open a dedicated restaurant list</p>
              </div>
              <button
                type="button"
                onClick={openFilters}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#f05a28]/20 bg-[#fff4ee] px-3 py-1.5 text-xs font-semibold text-[#f05a28] transition hover:bg-[#ffe8dc]"
              >
                <ListFilter className="h-3.5 w-3.5" />
                Filters
                {appliedFilterCount > 0 ? (
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f05a28] px-1.5 text-[10px] font-bold text-white">
                    {appliedFilterCount}
                  </span>
                ) : null}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {visibleCollections.map((collection, index) => (
                <motion.button
                  key={collection.id}
                  type="button"
                  onClick={() => navigate(`/dine-in/collections/${collection.id}`)}
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.05, duration: 0.35 }}
                  className={cn(
                    "group relative min-w-0 overflow-hidden rounded-2xl border bg-white text-left shadow-sm",
                    "transition-[transform,box-shadow] duration-200 ease-out",
                    "hover:-translate-y-1 hover:shadow-md",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2",
                    "focus-visible:-translate-y-1 focus-visible:shadow-md",
                  )}
                >
                  <div className={RESTAURANT_CARD_MEDIA_CLASS}>
                    <img
                      src={getDishImage(collection.image, index)}
                      alt={collection.title}
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        if (e.currentTarget.src !== RESTAURANT_IMAGE_FALLBACK) {
                          e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
                        }
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                      <p className="line-clamp-1 text-sm font-semibold">{collection.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-white/90">{collection.subtitle}</p>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>

            {!showAllCollections && dineCollections.length > 5 ? (
              <div className="mt-6 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAllCollections(true)}
                  className="rounded-full border-brand-orange/40 px-6 text-brand-deep hover:bg-brand-soft"
                >
                  View more
                  <ChevronDown className="ml-1 h-4 w-4" />
                </Button>
              </div>
            ) : null}
          </section>

          <section className="mt-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveVibe("all")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  activeVibe === "all"
                    ? "border-[#f05a28] bg-[#f05a28] text-white shadow-sm"
                    : "border-gray-200 bg-white text-gray-700 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                )}
              >
                All vibes
              </button>
              {vibePills.map((vibe) => {
                const Icon = vibe.icon;
                const selected = activeVibe === vibe.id;
                return (
                  <button
                    key={vibe.id}
                    type="button"
                    onClick={() => setActiveVibe(selected ? "all" : vibe.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      selected
                        ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28] shadow-sm"
                        : "border-gray-200 bg-white text-gray-700 hover:border-[#f05a28]/40 hover:text-[#f05a28]",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {vibe.label}
                  </button>
                );
              })}
            </div>

            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-gray-900">
                {filteredRestaurants.length} Dine Out Restaurants
              </h3>
              {appliedFilterCount > 0 ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-[#f05a28] hover:underline"
                  onClick={clearAllFilters}
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-[#f05a28] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2"
                  onClick={openSortFilters}
                >
                  <ListFilter className="h-3.5 w-3.5" />
                  Refine
                </button>
              )}
            </div>

            {loading ? (
              <div className={RESTAURANT_CARD_GRID_CLASS}>
                {Array.from({ length: restaurantGridPageSize }).map((_, index) => (
                  <RestaurantCardSkeleton key={index} />
                ))}
              </div>
            ) : filteredRestaurants.length === 0 ? (
              <div className="rounded-2xl border bg-white px-6 py-14 text-center shadow-sm">
                <p className="font-heading text-base font-semibold text-gray-900">No restaurants match</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try another vibe or clear your filters to see more places.
                </p>
                <Button
                  type="button"
                  className="mt-4 bg-[#f05a28] text-white hover:bg-[#d94f21]"
                  onClick={clearAllFilters}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <>
                <motion.div
                  className={RESTAURANT_CARD_GRID_CLASS}
                  initial="hidden"
                  animate="show"
                  variants={{
                    hidden: { opacity: 0 },
                    show: { opacity: 1, transition: { staggerChildren: 0.06 } },
                  }}
                >
                  {visibleRestaurants.map((restaurant) => (
                    <motion.button
                      key={getRestaurantCardKey(restaurant)}
                      type="button"
                      onClick={() => {
                        const offerCode = offerCodeMap.get(restaurant.branch_id);
                        navigate(
                          getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, {
                            mode: "dine-in",
                            offer: offerCode,
                          }),
                        );
                      }}
                      className="h-full text-left transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28]/70 focus-visible:ring-offset-2 focus-visible:-translate-y-1 [&_a]:pointer-events-none [&_button]:pointer-events-auto"
                      variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }}
                    >
                      <RestaurantCard restaurant={restaurant} />
                    </motion.button>
                  ))}
                </motion.div>

                {hasMoreRestaurants ? (
                  <div className="mt-8 flex justify-center">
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
      </div>

      <Dialog
        open={isFilterDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDraftFilters(appliedFilters);
            setDraftVibe(activeVibe);
          }
          setIsFilterDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="text-2xl">Filters</DialogTitle>
          </DialogHeader>

          <div className="grid min-h-[420px] grid-cols-[200px_1fr]">
            <div className="border-r bg-gray-50">
              {[
                { id: "sort" as FilterSection, label: "Sort by" },
                { id: "vibes" as FilterSection, label: "Vibes" },
                { id: "cuisines" as FilterSection, label: "Cuisines" },
                { id: "rating" as FilterSection, label: "Rating" },
                { id: "cost" as FilterSection, label: "Cost for two" },
                { id: "more" as FilterSection, label: "More filters" },
              ].map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveFilterSection(section.id)}
                  className={cn(
                    "block w-full border-l-2 px-5 py-4 text-left text-lg",
                    activeFilterSection === section.id
                      ? "border-l-[#f05a28] bg-white font-semibold text-[#f05a28]"
                      : "border-l-transparent text-gray-700",
                  )}
                >
                  {section.label}
                </button>
              ))}
            </div>

            <div className="p-6">
              {activeFilterSection === "sort" ? (
                <div className="space-y-4">
                  {[
                    { id: "popularity" as SortBy, label: "Popularity" },
                    { id: "rating_desc" as SortBy, label: "Rating: High to Low" },
                    { id: "cost_asc" as SortBy, label: "Cost: Low to High" },
                    { id: "cost_desc" as SortBy, label: "Cost: High to Low" },
                    { id: "distance" as SortBy, label: "Distance" },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setDraftFilters((prev) => ({ ...prev, sortBy: option.id }))}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded-full border",
                          draftFilters.sortBy === option.id
                            ? "border-[#f05a28] bg-[#f05a28]"
                            : "border-gray-300",
                        )}
                      />
                      <span className="text-base text-gray-800">{option.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {activeFilterSection === "cuisines" ? (
                <div className="grid grid-cols-2 gap-3">
                  {availableCuisines.map((cuisine) => {
                    const selected = draftFilters.cuisines.includes(cuisine);
                    return (
                      <button
                        key={cuisine}
                        type="button"
                        onClick={() => {
                          setDraftFilters((prev) => ({
                            ...prev,
                            cuisines: selected
                              ? prev.cuisines.filter((item) => item !== cuisine)
                              : [...prev.cuisines, cuisine],
                          }));
                        }}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-sm font-medium",
                          selected
                            ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                            : "border-gray-300 text-gray-700",
                        )}
                      >
                        {cuisine}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {activeFilterSection === "vibes" ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setDraftVibe("all")}
                    className={cn(
                      "rounded-lg border px-4 py-2 text-left text-sm font-medium",
                      draftVibe === "all"
                        ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                        : "border-gray-300 text-gray-700",
                    )}
                  >
                    Any vibe
                  </button>

                  <div className="grid grid-cols-2 gap-3">
                    {vibePills.map((vibe) => {
                      const Icon = vibe.icon;
                      const selected = draftVibe === vibe.id;
                      return (
                        <button
                          key={vibe.id}
                          type="button"
                          onClick={() => setDraftVibe(vibe.id)}
                          className={cn(
                            "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
                            selected
                              ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                              : "border-gray-300 text-gray-700",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          {vibe.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {activeFilterSection === "rating" ? (
                <div className="space-y-4">
                  {[
                    { value: 4.5, label: "Rating 4.5+" },
                    { value: 4.0, label: "Rating 4.0+" },
                    { value: null, label: "Any rating" },
                  ].map((option) => (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() => setDraftFilters((prev) => ({ ...prev, ratingMin: option.value }))}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded-full border",
                          draftFilters.ratingMin === option.value
                            ? "border-[#f05a28] bg-[#f05a28]"
                            : "border-gray-300",
                        )}
                      />
                      <span className="text-base text-gray-800">{option.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {activeFilterSection === "cost" ? (
                <div className="space-y-4">
                  {[
                    { id: "any" as CostRange, label: "Any cost" },
                    { id: "lt500" as CostRange, label: "Less than INR 500" },
                    { id: "500to900" as CostRange, label: "INR 500 to INR 900" },
                    { id: "gt900" as CostRange, label: "More than INR 900" },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setDraftFilters((prev) => ({ ...prev, costRange: option.id }))}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded-full border",
                          draftFilters.costRange === option.id
                            ? "border-[#f05a28] bg-[#f05a28]"
                            : "border-gray-300",
                        )}
                      />
                      <span className="text-base text-gray-800">{option.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {activeFilterSection === "more" ? (
                <div className="space-y-3">
                  {[
                    { key: "offersOnly" as MoreFilterKey, label: "Offers", icon: Percent, value: draftFilters.offersOnly },
                    {
                      key: "outdoorSeating" as MoreFilterKey,
                      label: "Outdoor seating",
                      icon: Trees,
                      value: draftFilters.outdoorSeating,
                    },
                    { key: "openNow" as MoreFilterKey, label: "Open now", icon: Clock3, value: draftFilters.openNow },
                    {
                      key: "petFriendly" as MoreFilterKey,
                      label: "Pet friendly",
                      icon: PawPrint,
                      value: draftFilters.petFriendly,
                    },
                  ].map((option) => {
                    const Icon = option.icon;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => toggleDraftMoreFilter(option.key)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-lg border px-4 py-3",
                          option.value
                            ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                            : "border-gray-300 text-gray-700",
                        )}
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <Icon className="h-4 w-4" />
                          {option.label}
                        </span>
                        <span
                          className={cn(
                            "h-4 w-4 rounded border",
                            option.value ? "border-[#f05a28] bg-[#f05a28]" : "border-gray-300",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t px-6 py-4">
            <Button
              type="button"
              variant="ghost"
              className="text-gray-700"
              onClick={() => {
                setDraftFilters(defaultFilters);
                setDraftVibe("all");
              }}
            >
              Clear all
            </Button>
            <Button type="button" className="bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={applyFilters}>
              Apply
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <MobileAppOnlyModal open={isMobileAppModalOpen} onOpenChange={setIsMobileAppModalOpen} />

    </AppLayout>
  );
};

export default DineIn;
