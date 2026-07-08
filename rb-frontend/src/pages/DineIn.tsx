import { useMemo, useState, useRef, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Clock3,
  CalendarDays,
  Crown,
  Gift,
  Heart,
  ChevronDown,
  ListFilter,
  PawPrint,
  Percent,
  SlidersHorizontal,
  Sparkles,
  ScanLine,
  Star,
  Trees,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import dineOutImage from "@/assets/dine_out.png";
import AppLayout from "@/components/layout/AppLayout";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useServiceRestaurants } from "@/hooks/useServiceRestaurants";
import {
  buildRestaurantOfferMap,
  buildRestaurantOfferCodeMap,
  restaurantIdsWithOffers,
  useMarketplaceOffers,
} from "@/hooks/useMarketplaceOffers";
import { getRestaurantCuisines } from "@/lib/serviceRestaurantFilters";
import {
  buildRestaurantReservePath,
  resolveBookingScanTarget,
} from "@/lib/qrBookingRedirect";
import { getRestaurantCardKey, getRestaurantBranchLabel, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary, restaurantRatingValue } from "@/lib/restaurantRating";
import type { RestaurantCard } from "@/types/customer";

const dishImageFallbacks = [
  "https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=800&q=80&auto=format&fit=crop",
];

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
  const { restaurants: dineInRestaurants, loading } = useServiceRestaurants("dine_in");
  const { offers: marketplaceOffers } = useMarketplaceOffers("dine_in");
  const [activeVibe, setActiveVibe] = useState<VibeId>("all");
  const [draftVibe, setDraftVibe] = useState<VibeId>("all");
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
  const [activeFilterSection, setActiveFilterSection] = useState<FilterSection>("sort");
  const [appliedFilters, setAppliedFilters] = useState<DineFilters>(defaultFilters);
  const [draftFilters, setDraftFilters] = useState<DineFilters>(defaultFilters);

  const dineInRestaurantsList = dineInRestaurants;

  const offers = useMemo(() => {
    const restaurantIds = new Set(dineInRestaurantsList.map((r) => r.id));
    return marketplaceOffers.filter((offer) => restaurantIds.has(offer.restaurantId));
  }, [marketplaceOffers, dineInRestaurantsList]);

  const offerIds = useMemo(() => restaurantIdsWithOffers(offers), [offers]);
  const offerMap = useMemo(() => buildRestaurantOfferMap(offers), [offers]);
  const offerCodeMap = useMemo(() => buildRestaurantOfferCodeMap(offers), [offers]);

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
    setScanPurpose("booking");
    setIsScanDialogOpen(true);
  };

  const handleScanQrMenu = () => {
    setScanPurpose("menu");
    setIsScanDialogOpen(true);
  };

  const [scanPurpose, setScanPurpose] = useState<"menu" | "booking">("menu");
  const [isScanDialogOpen, setIsScanDialogOpen] = useState(false);
  const [scanActive, setScanActive] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopScan = useCallback(() => {
    setScanActive(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isScanDialogOpen) {
      stopScan();
      setScanResult(null);
      setScanError(null);
    }
  }, [isScanDialogOpen, stopScan]);

  const startCameraScan = async () => {
    setScanError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setScanActive(true);

      // Use BarcodeDetector if available
      if ((window as any).BarcodeDetector) {
        try {
          const BarcodeDetector = (window as any).BarcodeDetector;
          const detector = new BarcodeDetector({ formats: ["qr_code"] });
          const detectLoop = async () => {
            if (!scanActive) return;
            try {
              const detections = await detector.detect(videoRef.current as HTMLVideoElement);
              if (detections && detections.length > 0) {
                handleDetectedCode(detections[0].rawValue || "");
                return;
              }
            } catch (err) {
              // ignore per-frame errors
            }
            requestAnimationFrame(detectLoop);
          };
          requestAnimationFrame(detectLoop);
        } catch (err) {
          setScanError("BarcodeDetector error");
        }
      } else {
        // Fallback: no automatic decoding, user can enter code manually
        setScanError("Camera ready — manual code entry available on this browser.");
      }
    } catch (err: any) {
      setScanError(err?.message || "Could not access camera");
    }
  };

  const handleManualCode = (code: string) => {
    handleDetectedCode(code);
  };

  const navigateToBookingReserve = useCallback(
    async (code: string) => {
      setIsScanDialogOpen(false);
      try {
        const target = await resolveBookingScanTarget(code, dineInRestaurantsList);
        if (!target) {
          toast.error(
            "Could not identify restaurant from this code. Try Advance Booking or open a restaurant and tap Reserve.",
          );
          return;
        }
        navigate(buildRestaurantReservePath(target.slug, target.branchId));
      } catch {
        toast.error("Could not load restaurant from QR code. Please try again.");
      }
    },
    [dineInRestaurantsList, navigate],
  );

  const handleDetectedCode = (code: string) => {
    const cleaned = code.trim();
    const match = cleaned.match(/\d+/);
    const restaurantId = match ? match[0] : cleaned || null;
    setScanResult(cleaned);
    stopScan();

    if (scanPurpose === "booking") {
      void navigateToBookingReserve(cleaned);
    }
    if (scanPurpose === "menu") {
      setIsScanDialogOpen(false);
      if (restaurantId) {
        navigate(`/restaurant/${restaurantId}?focus=menu&qr=${encodeURIComponent(cleaned)}`);
      } else if (cleaned.startsWith("http")) {
        // try to open URL
        window.open(cleaned, "_blank");
      }
    }
  };

  const handleScanActionNavigate = () => {
    if (!scanResult) return;
    void navigateToBookingReserve(scanResult);
  };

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

      const offersPass = !appliedFilters.offersOnly || offerIds.has(restaurant.id);

      const morePass =
        !appliedFilters.outdoorSeating &&
        (!appliedFilters.openNow || restaurant.is_open_now) &&
        !appliedFilters.petFriendly;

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

      return cuisinePass && ratingPass && costPass && offersPass && morePass && vibePass;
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
  }, [activeVibe, appliedFilters, dineInRestaurantsList, offerIds]);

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
    ];
  }, [dineInRestaurantsList]);

  return (
    <AppLayout>
      <div className="min-h-screen w-full bg-[#f8f8f8] pb-10">
        <section className="w-full px-4 py-4 md:px-6">
          <div className="relative h-72 w-full overflow-hidden rounded-2xl shadow-sm md:h-[420px]">
            <img
              src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1400&q=80&auto=format&fit=crop"
              alt="Top dining restaurants in Ahmedabad"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />
            <div className="absolute inset-y-0 left-0 flex max-w-sm flex-col justify-end px-8 pb-10 text-white">
              <h2 className="text-3xl font-bold leading-tight">
                Explore Top Dining Restaurants
                <br />
                in Ahmedabad
              </h2>
            </div>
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
              <div className="mt-3 overflow-y-auto max-h-[60vh] grid gap-2">
                {advanceFiltered.map((restaurant, idx) => (
                  <button
                    key={getRestaurantCardKey(restaurant)}
                    type="button"
                    onClick={() => handleSelectForReserve(restaurant)}
                    className="w-full flex items-center gap-3 rounded-lg p-3 hover:bg-muted transition-colors text-left"
                  >
                    <img
                      src={getRestaurantCoverImage(restaurant) ?? getDishImage(undefined, idx)}
                      alt={restaurant.name}
                      className="h-12 w-12 rounded-md object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{restaurant.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{getRestaurantBranchLabel(restaurant)}</p>
                      <p className="text-xs text-muted-foreground truncate">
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


        <section className="mt-4 w-full px-4 md:px-6">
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
                accent: "from-[#1f8ef1] to-[#4fb6ff]",
              },
              {
                title: "Scan QR for Menu",
                description: "Open the restaurant menu with a quick scan",
                icon: ScanLine,
                onClick: handleScanQrMenu,
                accent: "from-[#0f9d58] to-[#47c97f]",
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.title}
                  type="button"
                  onClick={action.onClick}
                  className="group overflow-hidden rounded-2xl border border-white/60 bg-white p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className={cn("mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white", action.accent)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-gray-900">{action.title}</p>
                  <p className="mt-1 text-xs text-gray-500">{action.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-5 w-full px-4 md:px-6">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-gray-900">Top Dine-Out Collections</p>
              <p className="text-xs text-gray-500">Tap a collection to open a dedicated restaurant list</p>
            </div>
          </div>

          <div className="overflow-x-auto scrollbar-hide">
            <div className="flex w-max gap-3 pb-1">
              {dineCollections.map((collection, index) => (
                <motion.button
                  key={collection.id}
                  type="button"
                  onClick={() => navigate(`/dine-in/collections/${collection.id}`)}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.05 }}
                  className="relative w-56 overflow-hidden rounded-xl border bg-white text-left"
                >
                  <img
                    src={getDishImage(collection.image, index)}
                    alt={collection.title}
                    className="h-32 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                    <p className="line-clamp-1 text-sm font-semibold">{collection.title}</p>
                    <p className="mt-1 line-clamp-1 text-xs text-white/90">{collection.subtitle}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
          </div>
        </section>

        <section className="mt-5 w-full px-4 md:px-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-gray-900">{filteredRestaurants.length} Dine Out Restaurants</h3>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#f05a28]"
              onClick={openFilters}
            >
              <ListFilter className="h-3.5 w-3.5" />
              Refine
            </button>
          </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-56 rounded-xl bg-muted animate-pulse" />
                ))}
              </div>
            ) : (
            <motion.div
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
            initial="hidden"
            animate="show"
            variants={{
              hidden: { opacity: 0 },
              show: { opacity: 1, transition: { staggerChildren: 0.06 } },
            }}
          >
            {filteredRestaurants.map((restaurant) => (
              <motion.button
                key={getRestaurantCardKey(restaurant)}
                type="button"
                onClick={() => {
                  const offerCode = offerCodeMap.get(restaurant.id);
                  navigate(
                    getRestaurantDetailPath(restaurant.slug, restaurant.branch_id, {
                      mode: "dine-in",
                      offer: offerCode,
                    }),
                  );
                }}
                className="text-left [&_a]:pointer-events-none [&_button]:pointer-events-auto"
                variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }}
              >
                <RestaurantCard restaurant={restaurant} offerLabel={offerMap.get(restaurant.id)} />
              </motion.button>
            ))}
          </motion.div>
            )}
        </section>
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
            <Button type="button" variant="ghost" className="text-gray-700" onClick={() => setDraftFilters(defaultFilters)}>
              Clear all
            </Button>
            <Button type="button" className="bg-[#f05a28] text-white hover:bg-[#d94f21]" onClick={applyFilters}>
              Apply
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Scan QR dialog */}
      <Dialog open={isScanDialogOpen} onOpenChange={setIsScanDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Scan QR / Enter Code</DialogTitle>
          </DialogHeader>
          <div className="px-4 pb-4">
            {!scanResult ? (
              <div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startCameraScan}
                    className="px-3 py-2 rounded-md bg-[#0f9d58] text-white"
                  >
                    Open Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => { stopScan(); setScanError(null); }}
                    className="px-3 py-2 rounded-md border"
                  >
                    Stop
                  </button>
                </div>

                {scanError && <p className="mt-2 text-xs text-red-500">{scanError}</p>}

                <div className="mt-3">
                  <video ref={videoRef} className="w-full rounded-md bg-black" playsInline />
                </div>

                <div className="mt-3">
                  <p className="text-xs text-muted-foreground">Or enter code manually</p>
                  <div className="flex gap-2 mt-2">
                    <Input placeholder="Enter QR code / restaurant id" onKeyDown={(e) => {
                      if (e.key === 'Enter') handleManualCode((e.target as HTMLInputElement).value);
                    }} />
                    <Button onClick={() => {
                      const v = (document.querySelector('.max-w-lg input') as HTMLInputElement)?.value || '';
                      handleManualCode(v);
                    }}>Use</Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-3">
                <p className="text-sm">Scanned: <span className="font-medium">{scanResult}</span></p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={handleScanActionNavigate} className="px-3 py-2 rounded-md bg-[#f05a28] text-white">Book a table</button>
                  <button onClick={() => { setIsScanDialogOpen(false); navigate(`/restaurant/${scanResult}`); }} className="px-3 py-2 rounded-md border">View restaurant</button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </AppLayout>
  );
};

export default DineIn;
