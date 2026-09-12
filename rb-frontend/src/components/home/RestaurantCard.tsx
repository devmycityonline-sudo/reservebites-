import { Star, Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { Restaurant as MockRestaurant } from "@/data/mockData";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";
import RestaurantFavoriteButton from "@/components/home/RestaurantFavoriteButton";
import { useLocation2 } from "@/components/location/LocationContext";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage, RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import {
  formatRestaurantCardServiceLine,
  getRestaurantCardBranchLine,
  getRestaurantCardCuisineChips,
  getRestaurantCardLocationLabel,
  resolveRestaurantCardDistanceKm,
  resolveRestaurantCardEtaMinutes,
  resolveRestaurantPriceTier,
} from "@/lib/restaurantCardDisplay";
import { getTemporaryClosureShortLabel } from "@/lib/restaurantClosure";
import { hasUsableGeoCoords } from "@/lib/locationCoords";
import {
  RESTAURANT_CARD_IMAGE_ACTION_GAP_CLASS,
  RESTAURANT_CARD_IMAGE_ACTION_INSET,
  RESTAURANT_CARD_IMAGE_ACTION_SURFACE,
} from "@/lib/restaurantCardImageActions";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Shared listing grid — keeps card (and image) widths consistent across home + service pages.
 * Column breakpoints must stay in sync with `useRestaurantGridPageSize`. */
export const RESTAURANT_CARD_GRID_CLASS =
  "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

/** Shorter shared media frame used on every restaurant card image. */
export const RESTAURANT_CARD_MEDIA_CLASS =
  "relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-muted";

const RESTAURANT_CARD_IMG_CLASS =
  "home-img-zoom absolute inset-0 h-full w-full object-cover object-center";

/** Compact rating tag — pairs with wishlist in top-right image cluster. */
function RestaurantCardRatingTag({ value }: { value: string }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-2.5 py-1 text-[11px] font-semibold leading-none text-foreground",
        RESTAURANT_CARD_IMAGE_ACTION_SURFACE,
      )}
      aria-label={`Rating ${value} out of 5`}
    >
      <Star className="h-3 w-3 shrink-0 fill-[#EF9F27] text-[#EF9F27]" aria-hidden />
      <span>{value}</span>
    </div>
  );
}

function RestaurantCardImageActions({
  restaurantId,
  ratingValue,
}: {
  restaurantId: number;
  ratingValue?: string | null;
}) {
  return (
    <div
      className={cn(
        "absolute z-10 flex flex-col items-end",
        RESTAURANT_CARD_IMAGE_ACTION_INSET,
        RESTAURANT_CARD_IMAGE_ACTION_GAP_CLASS,
      )}
    >
      {ratingValue ? <RestaurantCardRatingTag value={ratingValue} /> : null}
      <RestaurantFavoriteButton restaurantId={restaurantId} layout="cluster" />
    </div>
  );
}

function formatOfferBadgeLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "Offer";
  if (/^\d+(\.\d+)?%$/.test(trimmed)) return `${trimmed} OFF`;
  if (/^\d+(\.\d+)?\s*%$/i.test(trimmed)) return `${trimmed.replace(/\s+/g, "")} OFF`;
  return trimmed;
}

export function RestaurantCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("h-full overflow-hidden rounded-2xl border bg-card", className)}>
      <div className={cn(RESTAURANT_CARD_MEDIA_CLASS, "animate-pulse")} />
      <div className="space-y-1.5 p-2.5">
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

function isApiRestaurant(
  restaurant: CustomerRestaurantCard | MockRestaurant,
): restaurant is CustomerRestaurantCard {
  return typeof restaurant.id === "number";
}

const RestaurantCard = ({
  restaurant,
}: {
  restaurant: CustomerRestaurantCard | MockRestaurant;
}) => {
  const { location } = useLocation2();

  if (isApiRestaurant(restaurant)) {
    const image = getRestaurantCoverImage(restaurant);
    const branchLine = getRestaurantCardBranchLine(restaurant);
    const ratingSummary = formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count);
    const showRating = ratingSummary.hasReviews;
    const showClosedOverlay = restaurant.is_temporarily_closed || !restaurant.is_open_now;
    const closedOverlayLabel = restaurant.is_temporarily_closed
      ? getTemporaryClosureShortLabel(true, restaurant.temporarily_closed_until)
      : "Closed";
    const offerBadge = restaurant.offer_badge?.trim() || null;
    const premiumBadge =
      restaurant.premium_badge?.trim()
      || (restaurant.is_premium_listing ? 'Premium' : null);
    const etaMinutes = resolveRestaurantCardEtaMinutes(restaurant);
    const userLat = hasUsableGeoCoords(location) ? location!.lat : null;
    const userLng = hasUsableGeoCoords(location) ? location!.lng : null;
    const distanceKm = resolveRestaurantCardDistanceKm(restaurant, userLat, userLng);
    const serviceLine = formatRestaurantCardServiceLine(etaMinutes, distanceKm);
    const priceTier = resolveRestaurantPriceTier(restaurant.avg_cost_for_two, restaurant.price_range);
    const cuisineChips = getRestaurantCardCuisineChips(restaurant.cuisine_types);
    const locationLabel = getRestaurantCardLocationLabel(restaurant);
    const showCuisineRow = cuisineChips.length > 0 || priceTier != null;

    return (
      <div className="group relative h-full">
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
              {premiumBadge ? (
                <Badge className="absolute left-3 top-3 z-[1] border-0 bg-gradient-to-r from-amber-500 to-amber-700 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-lg">
                  {premiumBadge}
                </Badge>
              ) : null}
              {offerBadge ? (
                <Badge
                  className={cn(
                    'absolute left-3 z-[1] border-0 bg-gradient-to-r from-brand-orange to-brand-deep px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-lg',
                    premiumBadge ? 'top-10' : 'top-3',
                  )}
                >
                  {formatOfferBadgeLabel(offerBadge)}
                </Badge>
              ) : null}
              <RestaurantCardImageActions
                restaurantId={restaurant.id}
                ratingValue={showRating ? ratingSummary.avgText : null}
              />
              {!showClosedOverlay ? null : (
                <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center bg-black/40 px-3 text-center text-sm font-semibold text-white">
                  {closedOverlayLabel}
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col p-2.5">
              <h3 className="truncate text-sm font-heading font-semibold text-foreground">{restaurant.name}</h3>
              {serviceLine || branchLine ? (
                <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground">
                  {[serviceLine, branchLine].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              {showCuisineRow ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {cuisineChips.map((c) => (
                    <span
                      key={c}
                      className="home-cuisine-chip max-w-[6.5rem] truncate rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                    >
                      {c}
                    </span>
                  ))}
                  {priceTier ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {priceTier}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {locationLabel ? (
                <div className="mt-auto flex items-center gap-1 pt-1.5 text-[11px] text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="truncate">{locationLabel}</span>
                </div>
              ) : null}
            </div>
          </div>
        </Link>
      </div>
    );
  }

  const { id, name, cuisine, rating, priceRange, deliveryTime, distance, image, offer } = restaurant;
  const mockCuisineChips = (cuisine ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 3);
  const mockDeliveryTime = deliveryTime?.trim() ?? "";
  const mockDistance = distance?.trim() ?? "";
  const mockPriceRange = priceRange?.trim() ?? "";
  const showMockFooter = Boolean(mockDeliveryTime || mockDistance || mockPriceRange);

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
          {offer?.trim() ? (
            <div className="absolute bottom-2 left-2 z-[1]">
              <Badge className="gradient-primary border-0 text-xs font-bold text-primary-foreground">{offer.trim()}</Badge>
            </div>
          ) : null}
          <div
            className={cn(
              "absolute z-[1] flex flex-col items-end",
              RESTAURANT_CARD_IMAGE_ACTION_INSET,
              RESTAURANT_CARD_IMAGE_ACTION_GAP_CLASS,
            )}
          >
            <RestaurantCardRatingTag value={String(rating)} />
          </div>
        </div>
        <div className="flex flex-1 flex-col p-2.5">
          <h3 className="truncate text-sm font-heading font-semibold text-foreground">{name}</h3>
          {mockCuisineChips.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {mockCuisineChips.map((c) => (
                <span
                  key={c}
                  className="home-cuisine-chip max-w-[7rem] truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                >
                  {c}
                </span>
              ))}
            </div>
          ) : null}
          {showMockFooter ? (
            <div className="mt-auto flex items-center gap-3 pt-2 text-xs text-muted-foreground">
              {mockDeliveryTime ? (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden />
                  {mockDeliveryTime}
                </span>
              ) : null}
              {mockDistance ? (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" aria-hidden />
                  {mockDistance}
                </span>
              ) : null}
              {mockPriceRange ? <span>{mockPriceRange}</span> : null}
            </div>
          ) : null}
        </div>
      </div>
    </Link>
  );
};

export default RestaurantCard;
