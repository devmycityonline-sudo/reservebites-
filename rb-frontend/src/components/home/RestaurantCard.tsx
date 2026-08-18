import { Star, Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { Restaurant as MockRestaurant } from "@/data/mockData";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";
import RestaurantFavoriteButton from "@/components/home/RestaurantFavoriteButton";
import { getRestaurantBranchLabel, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage, RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { getTemporaryClosureShortLabel } from "@/lib/restaurantClosure";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Shared listing grid — keeps card (and image) widths consistent across home + service pages.
 * Column breakpoints must stay in sync with `useRestaurantGridPageSize`. */
export const RESTAURANT_CARD_GRID_CLASS =
  "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

/** Shorter shared media frame used on every restaurant card image. */
export const RESTAURANT_CARD_MEDIA_CLASS =
  "relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-muted";

const RESTAURANT_CARD_IMG_CLASS =
  "home-img-zoom absolute inset-0 h-full w-full object-cover object-center";

function formatCardCostLabel(restaurant: CustomerRestaurantCard): string | null {
  const avg = restaurant.avg_cost_for_two;
  if (avg != null && Number(avg) > 0) {
    return `₹${Number(avg).toLocaleString("en-IN")} for two`;
  }
  return null;
}

function isApiRestaurant(
  restaurant: CustomerRestaurantCard | MockRestaurant,
): restaurant is CustomerRestaurantCard {
  return typeof restaurant.id === "number";
}

function formatOfferBadgeLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "Offer";
  if (/^\d+(\.\d+)?%$/.test(trimmed)) return `${trimmed} OFF`;
  if (/^\d+(\.\d+)?\s*%$/i.test(trimmed)) return `${trimmed.replace(/\s+/g, "")} OFF`;
  return trimmed;
}

/** Resolve real ETA only — never invent minutes. */
function resolveEtaMinutes(restaurant: CustomerRestaurantCard): number | null {
  const raw = restaurant.estimated_delivery_minutes ?? restaurant.delivery_time_minutes;
  if (raw == null || Number.isNaN(Number(raw)) || Number(raw) <= 0) return null;
  return Math.round(Number(raw));
}

export function RestaurantCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("h-full overflow-hidden rounded-2xl border bg-card", className)}>
      <div className={cn(RESTAURANT_CARD_MEDIA_CLASS, "animate-pulse")} />
      <div className="space-y-2 p-3">
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
        <div className="flex gap-1.5 pt-1">
          <div className="h-5 w-14 animate-pulse rounded-full bg-muted" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}

const RestaurantCard = ({
  restaurant,
}: {
  restaurant: CustomerRestaurantCard | MockRestaurant;
}) => {
  if (isApiRestaurant(restaurant)) {
    const image = getRestaurantCoverImage(restaurant);
    const branchLabel = getRestaurantBranchLabel(restaurant);
    const ratingSummary = formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count);
    const showClosedOverlay = restaurant.is_temporarily_closed || !restaurant.is_open_now;
    const closedOverlayLabel = restaurant.is_temporarily_closed
      ? getTemporaryClosureShortLabel(true, restaurant.temporarily_closed_until)
      : "Closed";
    const offerBadge = restaurant.offer_badge?.trim() || null;
    const etaMinutes = resolveEtaMinutes(restaurant);
    const cuisineChips = (restaurant.cuisine_types || []).filter(Boolean).slice(0, 3);

    return (
      <div className="group relative h-full">
        <RestaurantFavoriteButton restaurantId={restaurant.id} className="z-20" />
        <Link
          to={getRestaurantDetailPath(restaurant.slug, restaurant.branch_id)}
          className="block h-full rb-focus-ring rounded-2xl"
        >
          <div className="home-card-lift home-shine relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card hover:shadow-xl hover:shadow-brand-orange/15">
            <div className={RESTAURANT_CARD_MEDIA_CLASS}>
              <img
                src={image}
                alt={restaurant.name}
                loading="lazy"
                className={RESTAURANT_CARD_IMG_CLASS}
                onError={(e) => {
                  if (e.currentTarget.src !== RESTAURANT_IMAGE_FALLBACK) {
                    e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
                  }
                }}
              />
              {offerBadge ? (
                <Badge className="absolute left-3 top-3 z-[1] border-0 bg-gradient-to-r from-brand-orange to-brand-deep px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-lg">
                  {formatOfferBadgeLabel(offerBadge)}
                </Badge>
              ) : null}
              {!showClosedOverlay ? null : (
                <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center bg-black/40 px-3 text-center text-sm font-semibold text-white">
                  {closedOverlayLabel}
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col p-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="truncate font-heading font-semibold text-foreground">{restaurant.name}</h3>
                {ratingSummary.hasReviews ? (
                  <div className="flex shrink-0 items-center gap-1 rounded-md bg-green-600 px-1.5 py-0.5 text-xs font-bold text-primary-foreground">
                    <Star className="h-3 w-3 fill-current" />
                    {ratingSummary.avgText}
                  </div>
                ) : null}
              </div>
              <p className="mt-1 truncate text-xs font-medium text-brand-deep">{branchLabel}</p>
              {cuisineChips.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {cuisineChips.map((c) => (
                    <span
                      key={c}
                      className="home-cuisine-chip max-w-[7rem] truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="mt-auto flex items-center gap-3 pt-2 text-xs text-muted-foreground">
                {etaMinutes != null ? (
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {etaMinutes} min
                  </span>
                ) : null}
                <span className="flex min-w-0 items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {restaurant.branch_city || restaurant.locality}
                </span>
                {(() => {
                  const cost = formatCardCostLabel(restaurant);
                  return cost ? <span className="shrink-0">{cost}</span> : null;
                })()}
              </div>
            </div>
          </div>
        </Link>
      </div>
    );
  }

  const { id, name, cuisine, rating, priceRange, deliveryTime, distance, image, offer } = restaurant;

  return (
    <Link to={`/restaurant/${id}`} className="group block h-full rb-focus-ring rounded-2xl">
      <div className="home-card-lift home-shine relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card hover:shadow-xl hover:shadow-brand-orange/15">
        <div className={RESTAURANT_CARD_MEDIA_CLASS}>
          <img
            src={image}
            alt={name}
            loading="lazy"
            className={RESTAURANT_CARD_IMG_CLASS}
            onError={(e) => {
              if (e.currentTarget.src !== RESTAURANT_IMAGE_FALLBACK) {
                e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
              }
            }}
          />
          {offer ? (
            <div className="absolute bottom-2 left-2 z-[1]">
              <Badge className="gradient-primary border-0 text-xs font-bold text-primary-foreground">{offer}</Badge>
            </div>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col p-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate font-heading font-semibold text-foreground">{name}</h3>
            <div className="flex shrink-0 items-center gap-1 rounded-md bg-green-600 px-1.5 py-0.5 text-xs font-bold text-primary-foreground">
              <Star className="h-3 w-3 fill-current" />
              {rating}
            </div>
          </div>
          {cuisine?.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {cuisine.slice(0, 3).map((c) => (
                <span
                  key={c}
                  className="home-cuisine-chip max-w-[7rem] truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                >
                  {c}
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-auto flex items-center gap-3 pt-2 text-xs text-muted-foreground">
            {deliveryTime ? (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {deliveryTime}
              </span>
            ) : null}
            {distance ? (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {distance}
              </span>
            ) : null}
            <span>{priceRange}</span>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default RestaurantCard;
