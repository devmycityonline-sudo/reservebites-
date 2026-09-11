import { useMemo, useState } from "react";
import { Clock, MapPin } from "lucide-react";

import RestaurantReviewsSection from "@/components/restaurants/RestaurantReviewsSection";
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

  const branchId = selectedBranchId ?? selectedBranch?.id ?? null;
  const ratingSummary = formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count);
  const cuisines = restaurant.cuisine_types ?? [];
  const etaMinutes = resolveRestaurantCardEtaMinutes(restaurant);

  const locationLabel = selectedBranch
    ? [selectedBranch.city, selectedBranch.address_line1 || selectedBranch.address]
        .filter(Boolean)
        .join(" · ")
    : [restaurant.locality, restaurant.city, restaurant.address_line1].filter(Boolean).join(" · ");

  const coverImage = useMemo(() => {
    const candidates = [
      restaurant.cover_image,
      restaurant.banner,
      ...(restaurant.restaurant_gallery ?? []),
      ...(restaurant.food_gallery ?? []),
    ];
    for (const url of candidates) {
      if (url?.trim()) {
        const resolved = resolveMediaUrl(url);
        if (resolved) return resolved;
      }
    }
    return getRestaurantCoverImage(restaurant);
  }, [restaurant]);

  const reviewsLabel = ratingSummary.hasReviews
    ? `${ratingSummary.avgText}★ ${ratingSummary.countText}`
    : ratingSummary.countText;

  const etaLabel =
    currentMode === "dine-in"
      ? null
      : etaMinutes != null
        ? `~${etaMinutes} min`
        : null;

  return (
    <>
      <section
        className={cn(
          "relative isolate overflow-hidden rounded-2xl sm:rounded-3xl",
          className,
        )}
      >
        <div className="relative h-[220px] sm:h-[260px] md:h-[300px]">
          <img
            src={coverImage}
            alt={restaurant.name}
            className="absolute inset-0 h-full w-full object-cover"
            decoding="async"
            draggable={false}
          />

          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15" />

          {toolbar ? (
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-5">
              {toolbar}
            </div>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/75 sm:text-[11px]">
              ReserveBites
            </p>

            <h1 className="mt-1 font-heading text-2xl font-bold leading-tight text-white sm:text-3xl md:text-4xl">
              {restaurant.name}
            </h1>

            {cuisines.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-3">
                {cuisines.slice(0, 6).map((cuisine) => (
                  <span
                    key={cuisine}
                    className="rounded-full border border-white/25 bg-black/30 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm"
                  >
                    {cuisine}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/85 sm:text-sm">
              <button
                type="button"
                onClick={() => setReviewsOpen(true)}
                className="transition-colors hover:text-white"
              >
                {reviewsLabel}
              </button>

              {locationLabel ? (
                <>
                  <span className="text-white/40">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-white/70" aria-hidden />
                    <span className="line-clamp-1">{locationLabel}</span>
                  </span>
                </>
              ) : null}

              {etaLabel ? (
                <>
                  <span className="text-white/40">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-white/70" aria-hidden />
                    {etaLabel}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </section>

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
    </>
  );
}
