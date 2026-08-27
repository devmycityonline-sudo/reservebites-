import { useId, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bike,
  ChevronLeft,
  ChevronRight,
  Expand,
  Info,
  Layers,
  MapPin,
  Sparkles,
  Star,
  Users,
  Utensils,
  X,
} from "lucide-react";

import RestaurantReviewsSection from "@/components/restaurants/RestaurantReviewsSection";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { resolveRestaurantCardEtaMinutes } from "@/lib/restaurantCardDisplay";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { cn } from "@/lib/utils";
import type { PublicBranch, RestaurantDetail } from "@/types/customer";

export type RestaurantDetailHeaderProps = {
  restaurant: RestaurantDetail;
  selectedBranch: PublicBranch | null;
  selectedBranchId?: number | null;
  currentMode?: "delivery" | "dine-in" | "takeaway" | "drive-through";
  className?: string;
  toolbar?: React.ReactNode;
};

export function RestaurantDetailHeader({
  restaurant,
  selectedBranch,
  selectedBranchId,
  currentMode = "delivery",
  className,
  toolbar,
}: RestaurantDetailHeaderProps) {
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const reduceMotion = useReducedMotion();
  const clipId = useId().replace(/:/g, "_");

  const branchId = selectedBranchId ?? selectedBranch?.id ?? null;
  const ratingSummary = formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count);
  const cuisines = restaurant.cuisine_types ?? [];
  const etaMinutes = resolveRestaurantCardEtaMinutes(restaurant);

  const locationLabel = selectedBranch
    ? [selectedBranch.city, selectedBranch.address_line1 || selectedBranch.address]
        .filter(Boolean)
        .join(" · ")
    : [restaurant.locality, restaurant.city].filter(Boolean).join(" · ");

  const avgCostForTwo =
    restaurant.avg_cost_for_two != null && Number(restaurant.avg_cost_for_two) > 0
      ? Number(restaurant.avg_cost_for_two)
      : null;
  const costLabel =
    avgCostForTwo != null ? `₹${avgCostForTwo.toLocaleString("en-IN")}` : null;

  const isOpenNow = selectedBranch?.is_open_now ?? restaurant.is_open_now ?? true;
  const isTemporarilyClosed = restaurant.is_temporarily_closed ?? false;

  // Aggregate all gallery images dynamically
  const galleryImages = useMemo(() => {
    const images: string[] = [];
    const add = (url?: string | null) => {
      if (url && typeof url === "string" && url.trim()) {
        const resolved = resolveMediaUrl(url);
        if (resolved && !images.includes(resolved)) images.push(resolved);
      }
    };
    if (restaurant.cover_image) add(restaurant.cover_image);
    if (restaurant.banner) add(restaurant.banner);
    (restaurant.restaurant_gallery ?? []).forEach(add);
    (restaurant.food_gallery ?? []).forEach(add);
    if (images.length === 0) {
      images.push(getRestaurantCoverImage(restaurant));
    }
    return images;
  }, [restaurant]);

  const currentCoverImage = galleryImages[activeImageIndex] || galleryImages[0] || getRestaurantCoverImage(restaurant);

  const nextImage = () => {
    setActiveImageIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const prevImage = () => {
    setActiveImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  // Dual-tone restaurant heading formatting
  const { namePrefix, nameSuffix } = useMemo(() => {
    const parts = (restaurant.name || "").trim().split(/\s+/);
    if (parts.length > 1) {
      const suffix = parts.pop();
      return { namePrefix: parts.join(" "), nameSuffix: suffix };
    }
    return { namePrefix: restaurant.name || "", nameSuffix: "" };
  }, [restaurant.name]);

  const fadeUp = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
      };

  return (
    <>
      <section
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "group relative isolate overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#090A0C] via-[#0E1013] to-[#14161B] shadow-[0_20px_50px_rgba(0,0,0,0.6)] sm:rounded-3xl",
          className,
        )}
      >
        {/* Ambient background light gradients */}
        <div
          className="pointer-events-none absolute -left-28 -top-28 h-[450px] w-[450px] rounded-full bg-[radial-gradient(circle,_rgba(255,109,0,0.22)_0%,_transparent_70%)] blur-3xl transition-opacity duration-700 group-hover:opacity-100"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[radial-gradient(circle,_rgba(255,87,34,0.12)_0%,_transparent_70%)] blur-2xl"
          aria-hidden
        />

        {/* Decorative floating culinary element 1: Fresh Sliced Tomato Silhouette */}
        <motion.div
          animate={reduceMotion ? {} : { y: [0, -7, 0], rotate: [0, 4, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute right-[52%] top-8 z-10 hidden xl:block"
          aria-hidden
        >
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-red-500/90 via-red-600 to-amber-700/80 p-1 shadow-[0_8px_24px_rgba(239,68,68,0.45)] ring-2 ring-red-400/30 backdrop-blur-md">
            <div className="flex h-full w-full items-center justify-center rounded-full border border-white/20 bg-red-900/60 text-xs font-bold text-amber-200">
              <span className="opacity-80">🍅</span>
            </div>
          </div>
        </motion.div>

        {/* Decorative floating culinary element 2: Basil Leaf Accents */}
        <motion.div
          animate={reduceMotion ? {} : { y: [0, 6, 0], rotate: [0, -6, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          className="pointer-events-none absolute bottom-20 left-4 z-10 hidden sm:block"
          aria-hidden
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-950/70 border border-emerald-500/30 text-emerald-400 shadow-[0_4px_16px_rgba(16,185,129,0.3)] backdrop-blur-md">
            <span className="text-sm">🍃</span>
          </div>
        </motion.div>

        {/* Floating Glowing Particle Embers */}
        <div className="pointer-events-none absolute bottom-8 left-16 opacity-60" aria-hidden>
          <div className="h-2 w-2 animate-pulse rounded-full bg-amber-400/80 shadow-[0_0_12px_#FFA000]" />
        </div>
        <div className="pointer-events-none absolute top-24 left-10 opacity-50" aria-hidden>
          <div className="h-1.5 w-1.5 animate-ping rounded-full bg-orange-500/60 shadow-[0_0_8px_#FF6D00]" />
        </div>

        {/* Top Floating Action Bar (Back, Share, Heart) */}
        {toolbar ? (
          <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between p-3.5 sm:p-5">
            {toolbar}
          </div>
        ) : null}

        {/* Desktop & Large Screen Layout (>= lg) */}
        <div className="hidden lg:grid lg:min-h-[460px] lg:grid-cols-12 xl:min-h-[490px]">
          {/* Left Column: Restaurant Info, Cuisines & Stats Capsule */}
          <div className="relative z-20 flex flex-col justify-between p-7 pt-16 lg:col-span-6 lg:p-9 lg:pt-18 xl:col-span-5 xl:p-10 xl:pt-20">
            <motion.div {...fadeUp} className="space-y-3.5">
              {/* Brand, Branch & Live Status Indicator */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.26em] text-[#FF7A1A] drop-shadow-[0_2px_8px_rgba(255,122,26,0.4)]">
                  RESERVEBITES
                </span>

                {isOpenNow && !isTemporarilyClosed ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 backdrop-blur-md">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                    Open Now
                  </span>
                ) : null}

                {selectedBranch?.name && selectedBranch.name !== restaurant.name ? (
                  <>
                    <span className="text-white/30">·</span>
                    <span className="truncate text-xs font-semibold text-white/60">
                      {selectedBranch.name}
                    </span>
                  </>
                ) : null}
              </div>

              {/* High-Impact Restaurant Heading */}
              <h1 className="font-heading text-3xl font-black leading-[1.12] tracking-tight text-white sm:text-4xl xl:text-[44px]">
                {namePrefix ? (
                  <>
                    <span className="text-white drop-shadow-md">{namePrefix} </span>
                    <span className="bg-gradient-to-r from-[#FFA040] via-[#FF6D00] to-[#E65100] bg-clip-text text-transparent drop-shadow-[0_4px_16px_rgba(255,109,0,0.45)]">
                      {nameSuffix}
                    </span>
                  </>
                ) : (
                  <span className="text-white drop-shadow-md">{restaurant.name}</span>
                )}
              </h1>

              {/* Tagline / Description */}
              <p className="line-clamp-2 max-w-lg text-xs leading-relaxed text-gray-300/90 sm:text-sm">
                {restaurant.description?.trim() ||
                  (locationLabel
                    ? `${locationLabel} · Handpicked culinary experiences crafted with passion.`
                    : "Handpicked restaurants, curated for you. Taste. Enjoy. Repeat.")}
              </p>

              {/* Cuisine Badges with Interactive Hover Lift */}
              {cuisines.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1 sm:gap-2">
                  {cuisines.slice(0, 6).map((cuisine) => (
                    <span
                      key={cuisine}
                      className="cursor-default rounded-full border border-white/10 bg-white/[0.07] px-3.5 py-1 text-xs font-medium text-gray-200 shadow-sm backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-500/40 hover:bg-orange-500/15 hover:text-white hover:shadow-[0_0_12px_rgba(255,109,0,0.3)]"
                    >
                      {cuisine}
                    </span>
                  ))}
                </div>
              ) : null}
            </motion.div>

            {/* Bottom Section: 3-Column Stats Capsule & Gallery Indicator */}
            <div className="mt-6 space-y-4">
              {/* Stats Capsule Card with Glowing Glassmorphism */}
              <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-[#14161A]/90 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-all duration-300 hover:border-orange-500/40 hover:shadow-[0_0_28px_rgba(255,109,0,0.22)] xl:p-4">
                {/* 1. Rating Pill (Opens Reviews Sheet with interactive prompt) */}
                <button
                  type="button"
                  onClick={() => setReviewsOpen(true)}
                  className="group/stat flex flex-1 items-center gap-2.5 text-left transition-transform hover:scale-[1.02]"
                  aria-label="View restaurant reviews"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-500/40 bg-gradient-to-br from-[#FF6D00]/25 to-[#FF3D00]/15 text-[#FF7A1A] shadow-[0_0_14px_rgba(255,109,0,0.28)] transition-all duration-200 group-hover/stat:rotate-12 group-hover/stat:scale-110">
                    <Star className="h-5 w-5 fill-[#FF6D00]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="truncate text-xs font-black text-white sm:text-sm">
                        {ratingSummary.hasReviews
                          ? `${ratingSummary.avgText}★`
                          : restaurant.avg_rating != null
                            ? `${Number(restaurant.avg_rating).toFixed(1)}★`
                            : "4.5+"}
                      </p>
                      <span className="text-[10px] text-orange-400 opacity-0 transition-opacity group-hover/stat:opacity-100">
                        →
                      </span>
                    </div>
                    <p className="truncate text-[10px] font-semibold text-gray-400 transition-colors group-hover/stat:text-orange-300 sm:text-[11px]">
                      {ratingSummary.hasReviews ? ratingSummary.countText : "Ratings"}
                    </p>
                  </div>
                </button>

                <div className="h-9 w-px shrink-0 bg-white/15" />

                {/* 2. Delivery / Service ETA */}
                <div className="group/stat flex flex-1 items-center gap-2.5 px-2 text-left">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-500/40 bg-gradient-to-br from-[#FF6D00]/25 to-[#FF3D00]/15 text-[#FF7A1A] shadow-[0_0_14px_rgba(255,109,0,0.28)] transition-transform duration-200 group-hover/stat:scale-110">
                    {currentMode === "dine-in" ? (
                      <Utensils className="h-5 w-5" />
                    ) : (
                      <Bike className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-white sm:text-sm">
                      {currentMode === "dine-in"
                        ? "Dine-in"
                        : etaMinutes != null
                          ? `${etaMinutes} Min`
                          : "30 Min"}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-gray-400 sm:text-[11px]">
                      {currentMode === "dine-in"
                        ? "Table Service"
                        : currentMode === "takeaway"
                          ? "Fast Pickup"
                          : "Delivery"}
                    </p>
                  </div>
                </div>

                <div className="h-9 w-px shrink-0 bg-white/15" />

                {/* 3. Cost for Two / Diners */}
                <div className="group/stat flex flex-1 items-center gap-2.5 pl-2 text-left">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-500/40 bg-gradient-to-br from-[#FF6D00]/25 to-[#FF3D00]/15 text-[#FF7A1A] shadow-[0_0_14px_rgba(255,109,0,0.28)] transition-transform duration-200 group-hover/stat:scale-110">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-white sm:text-sm">
                      {costLabel || "10K+"}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-gray-400 sm:text-[11px]">
                      {costLabel ? "For two" : "Happy Diners"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Gallery Indicator & Interactive Controls */}
              <div className="flex items-center justify-between pt-1">
                {/* Pagination Dots */}
                <div className="flex items-center gap-1.5">
                  {galleryImages.slice(0, 5).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={cn(
                        "h-2 rounded-full transition-all duration-300",
                        activeImageIndex === idx
                          ? "w-7 bg-gradient-to-r from-[#FFA040] via-[#FF6D00] to-[#E65100] shadow-[0_0_10px_#FF6D00]"
                          : "w-2 bg-white/25 hover:bg-white/50",
                      )}
                      aria-label={`View restaurant image ${idx + 1}`}
                    />
                  ))}
                </div>

                {/* Quick Gallery Lightbox Trigger */}
                {galleryImages.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setGalleryOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 transition-colors hover:text-orange-400"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>View all {galleryImages.length} photos</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Right Column: Dynamic Restaurant Image with Organic Curved Swoosh */}
          <div className="relative h-full min-h-[460px] overflow-hidden lg:col-span-6 xl:col-span-7 xl:min-h-[490px]">
            {/* SVG Definitions for the Curved Swoosh */}
            <svg className="absolute inset-0 h-0 w-0" aria-hidden>
              <defs>
                <clipPath id={`curved-hero-clip-${clipId}`} clipPathUnits="objectBoundingBox">
                  <path d="M 0.22 0 C 0.08 0.12, -0.04 0.42, 0.06 0.72 C 0.12 0.88, 0.24 0.96, 0.36 1 L 1 1 L 1 0 Z" />
                </clipPath>
                <linearGradient id={`orange-swoosh-grad-${clipId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFB366" />
                  <stop offset="30%" stopColor="#FF7A1A" />
                  <stop offset="70%" stopColor="#FF5722" />
                  <stop offset="100%" stopColor="#E64A19" />
                </linearGradient>
                <filter id={`swoosh-glow-${clipId}`} x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>
            </svg>

            {/* Glowing Orange Curved Border Line (Dual Layer for Neon Halo) */}
            <svg
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden
            >
              {/* Outer Neon Glow */}
              <path
                d="M 22 0 C 8 12, -4 42, 6 72 C 12 88, 24 96, 36 100"
                fill="none"
                stroke="#FF6D00"
                strokeWidth="5"
                opacity="0.45"
                filter={`url(#swoosh-glow-${clipId})`}
                vectorEffect="non-scaling-stroke"
              />
              {/* Crisp Core Stroke */}
              <path
                d="M 22 0 C 8 12, -4 42, 6 72 C 12 88, 24 96, 36 100"
                fill="none"
                stroke={`url(#orange-swoosh-grad-${clipId})`}
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Clipped Restaurant Image Container */}
            <div
              className="absolute inset-0 h-full w-full overflow-hidden"
              style={{ clipPath: `url(#curved-hero-clip-${clipId})` }}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={currentCoverImage}
                  src={currentCoverImage}
                  alt={restaurant.name}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-105"
                  initial={{ opacity: 0.5, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.5 }}
                  transition={{ duration: 0.4 }}
                  decoding="async"
                  draggable={false}
                />
              </AnimatePresence>

              {/* Inner dark gradient vignettes for depth */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-transparent" />

              {/* Status Badge Over Image */}
              {isTemporarilyClosed ? (
                <Badge className="absolute right-6 top-6 z-20 border-0 bg-amber-600/95 text-white shadow-xl backdrop-blur-md">
                  Temporarily closed
                </Badge>
              ) : isOpenNow === false ? (
                <Badge className="absolute right-6 top-6 z-20 border-0 bg-gray-900/90 text-white shadow-xl backdrop-blur-md">
                  Closed for orders
                </Badge>
              ) : null}

              {/* Interactive Left/Right Arrow Overlays on Hover */}
              {galleryImages.length > 1 ? (
                <div
                  className={cn(
                    "absolute inset-y-0 right-4 z-20 flex items-center gap-2 transition-opacity duration-300",
                    isHovered ? "opacity-100" : "opacity-0",
                  )}
                >
                  <button
                    type="button"
                    onClick={prevImage}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-lg backdrop-blur-md transition-all hover:scale-110 hover:bg-black/80"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={nextImage}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-lg backdrop-blur-md transition-all hover:scale-110 hover:bg-black/80"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              ) : null}

              {/* Photo Count Tag on bottom right */}
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="absolute bottom-5 right-6 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-all hover:scale-105 hover:bg-black/80 hover:border-orange-500/50"
              >
                <Expand className="h-3.5 w-3.5 text-orange-400" />
                <span>{galleryImages.length} Photo{galleryImages.length === 1 ? "" : "s"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Responsive Layout (< lg) */}
        <div className="flex flex-col lg:hidden">
          {/* Mobile Image Showcase */}
          <div className="relative h-64 w-full overflow-hidden sm:h-76">
            <AnimatePresence mode="wait">
              <motion.img
                key={currentCoverImage}
                src={currentCoverImage}
                alt={restaurant.name}
                className="h-full w-full object-cover"
                initial={{ opacity: 0.8 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.8 }}
                transition={{ duration: 0.3 }}
                decoding="async"
                draggable={false}
              />
            </AnimatePresence>

            {/* Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0C0D0E] via-[#0C0D0E]/40 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-transparent" />

            {/* Glowing Curved Swoosh Transition */}
            <svg
              className="pointer-events-none absolute bottom-0 inset-x-0 z-10 h-8 w-full"
              viewBox="0 0 100 20"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path d="M 0 20 Q 50 0 100 20 L 100 20 L 0 20 Z" fill="#0C0D0E" />
              <path
                d="M 0 20 Q 50 0 100 20"
                fill="none"
                stroke="#FF6D00"
                strokeWidth="2.5"
                style={{ filter: "drop-shadow(0 0 8px #FF6D00)" }}
              />
            </svg>

            {/* Status Badges */}
            {isTemporarilyClosed ? (
              <Badge className="absolute left-4 top-16 z-20 border-0 bg-amber-600/95 text-white shadow-lg backdrop-blur-md">
                Temporarily closed
              </Badge>
            ) : isOpenNow === false ? (
              <Badge className="absolute left-4 top-16 z-20 border-0 bg-gray-900/90 text-white shadow-lg backdrop-blur-md">
                Closed
              </Badge>
            ) : null}

            {/* Mobile Photo Count Tag */}
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="absolute bottom-6 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md"
            >
              <Expand className="h-3 w-3 text-orange-400" />
              <span>{galleryImages.length} Photo{galleryImages.length === 1 ? "" : "s"}</span>
            </button>
          </div>

          {/* Mobile Content Section */}
          <div className="relative z-20 space-y-4 p-4 pt-1 sm:p-6 sm:pt-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#FF7A1A] sm:text-xs">
                  RESERVEBITES
                </span>
                {isOpenNow && !isTemporarilyClosed ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Open
                  </span>
                ) : null}
              </div>

              <h1 className="font-heading mt-1 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">
                {namePrefix ? (
                  <>
                    <span className="text-white">{namePrefix} </span>
                    <span className="bg-gradient-to-r from-[#FFA040] via-[#FF6D00] to-[#E65100] bg-clip-text text-transparent">
                      {nameSuffix}
                    </span>
                  </>
                ) : (
                  <span className="text-white">{restaurant.name}</span>
                )}
              </h1>

              <p className="mt-1.5 line-clamp-2 text-xs text-gray-300/85 sm:text-sm">
                {restaurant.description?.trim() ||
                  (locationLabel
                    ? `${locationLabel} · Handpicked culinary experiences.`
                    : "Handpicked restaurants, curated for you. Taste. Enjoy. Repeat.")}
              </p>

              {cuisines.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {cuisines.slice(0, 5).map((cuisine) => (
                    <span
                      key={cuisine}
                      className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-gray-200 backdrop-blur-md"
                    >
                      {cuisine}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Mobile Stats Capsule Card */}
            <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-[#14161A]/95 p-3 shadow-xl backdrop-blur-xl">
              {/* Rating */}
              <button
                type="button"
                onClick={() => setReviewsOpen(true)}
                className="flex flex-1 items-center gap-2 text-left"
                aria-label="View restaurant reviews"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/30 bg-[#FF5722]/15 text-[#FF6D00]">
                  <Star className="h-3.5 w-3.5 fill-[#FF6D00]" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white">
                    {ratingSummary.hasReviews
                      ? `${ratingSummary.avgText}★`
                      : restaurant.avg_rating != null
                        ? `${Number(restaurant.avg_rating).toFixed(1)}★`
                        : "4.5+"}
                  </p>
                  <p className="truncate text-[10px] font-medium text-gray-400">
                    {ratingSummary.hasReviews ? ratingSummary.countText : "Ratings"}
                  </p>
                </div>
              </button>

              <div className="h-7 w-px shrink-0 bg-white/10" />

              {/* Delivery ETA */}
              <div className="flex flex-1 items-center gap-2 px-1 text-left">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/30 bg-[#FF5722]/15 text-[#FF6D00]">
                  {currentMode === "dine-in" ? (
                    <Utensils className="h-3.5 w-3.5" />
                  ) : (
                    <Bike className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white">
                    {currentMode === "dine-in"
                      ? "Dine-in"
                      : etaMinutes != null
                        ? `${etaMinutes}m`
                        : "30m"}
                  </p>
                  <p className="truncate text-[10px] font-medium text-gray-400">
                    {currentMode === "dine-in" ? "Table" : "Delivery"}
                  </p>
                </div>
              </div>

              <div className="h-7 w-px shrink-0 bg-white/10" />

              {/* Cost for Two */}
              <div className="flex flex-1 items-center gap-2 pl-1 text-left">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/30 bg-[#FF5722]/15 text-[#FF6D00]">
                  <Users className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white">
                    {costLabel || "10K+"}
                  </p>
                  <p className="truncate text-[10px] font-medium text-gray-400">
                    {costLabel ? "For two" : "Diners"}
                  </p>
                </div>
              </div>
            </div>

            {/* Gallery Indicator Dots on Mobile */}
            {galleryImages.length > 1 ? (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {galleryImages.slice(0, 5).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      activeImageIndex === idx
                        ? "w-6 bg-gradient-to-r from-[#FF8A3D] to-[#FF6D00]"
                        : "w-2 bg-white/25",
                    )}
                    aria-label={`View restaurant image ${idx + 1}`}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Customer Reviews Sheet */}
      <Sheet open={reviewsOpen} onOpenChange={setReviewsOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="text-left">
            <SheetTitle>Customer reviews</SheetTitle>
            <SheetDescription>What diners say about {restaurant.name}</SheetDescription>
          </SheetHeader>
          <div className="mt-5">
            <RestaurantReviewsSection
              restaurantId={restaurant.id}
              restaurantName={restaurant.name}
              branchId={branchId}
              avgRating={restaurant.avg_rating}
              reviewCount={restaurant.review_count}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Interactive Gallery Lightbox Dialog */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent className="max-w-4xl border-white/10 bg-[#0C0D0E] p-4 text-white sm:p-6">
          <DialogTitle className="text-lg font-bold text-white">
            {restaurant.name} Photo Gallery
          </DialogTitle>
          <div className="mt-4 space-y-4">
            {/* Active Highlight Photo */}
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-white/15 bg-black">
              <img
                src={currentCoverImage}
                alt={restaurant.name}
                className="h-full w-full object-cover"
              />
              {galleryImages.length > 1 ? (
                <div className="absolute inset-y-0 inset-x-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={prevImage}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white shadow-xl backdrop-blur-md transition-all hover:scale-110 hover:bg-black/90"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={nextImage}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white shadow-xl backdrop-blur-md transition-all hover:scale-110 hover:bg-black/90"
                    aria-label="Next image"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </div>
              ) : null}
            </div>

            {/* Thumbnail Strip */}
            {galleryImages.length > 1 ? (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {galleryImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={cn(
                      "relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border transition-all",
                      activeImageIndex === idx
                        ? "border-[#FF6D00] ring-2 ring-[#FF6D00]/50"
                        : "border-white/15 opacity-60 hover:opacity-100",
                    )}
                  >
                    <img src={img} alt={`Thumbnail ${idx + 1}`} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
