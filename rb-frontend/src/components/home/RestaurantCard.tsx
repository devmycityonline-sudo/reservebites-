import { Star, Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { Restaurant as MockRestaurant } from "@/data/mockData";
import type { RestaurantCard as CustomerRestaurantCard } from "@/types/customer";
import RestaurantFavoriteButton from "@/components/home/RestaurantFavoriteButton";
import { getRestaurantBranchLabel, getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { getTemporaryClosureShortLabel } from "@/lib/restaurantClosure";
import { Badge } from "@/components/ui/badge";

const priceRangeLabel: Record<string, string> = {
  budget: "₹",
  mid: "₹₹",
  premium: "₹₹₹",
  "": "₹₹",
};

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

    return (
      <div className="group relative">
        <RestaurantFavoriteButton restaurantId={restaurant.id} className="z-20" />
        <Link to={getRestaurantDetailPath(restaurant.slug, restaurant.branch_id)} className="block">
          <div className="relative overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-lg hover:shadow-primary/5">
            <div className="relative h-44 overflow-hidden">
              <img
                src={image}
                alt={restaurant.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              {offerBadge ? (
                <Badge className="absolute left-3 top-3 z-[1] border-0 bg-gradient-to-r from-[#f05a28] to-[#e8471a] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-lg">
                  {formatOfferBadgeLabel(offerBadge)}
                </Badge>
              ) : null}
              {!showClosedOverlay ? null : (
                <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center bg-black/40 px-3 text-center text-sm font-semibold text-white">
                  {closedOverlayLabel}
                </div>
              )}
            </div>
            <div className="p-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="truncate font-heading font-semibold text-foreground">{restaurant.name}</h3>
                {ratingSummary.hasReviews ? (
                  <div className="flex shrink-0 items-center gap-1 rounded-md bg-green-600 px-1.5 py-0.5 text-xs font-bold text-primary-foreground">
                    <Star className="h-3 w-3 fill-current" />
                    {ratingSummary.avgText}
                  </div>
                ) : null}
              </div>
              <p className="mt-1 truncate text-xs font-medium text-[#f05a28]">{branchLabel}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{restaurant.cuisine_types.join(", ")}</p>
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  ~30 min
                </span>
                <span className="flex items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {restaurant.branch_city || restaurant.locality}
                </span>
                <span>{priceRangeLabel[restaurant.price_range] ?? "₹₹"}</span>
              </div>
            </div>
          </div>
        </Link>
      </div>
    );
  }

  const { id, name, cuisine, rating, priceRange, deliveryTime, distance, image, offer } = restaurant;

  return (
    <Link to={`/restaurant/${id}`} className="group block">
      <div className="relative overflow-hidden rounded-xl bg-card border transition-shadow hover:shadow-lg hover:shadow-primary/5">
        <div className="relative h-44 overflow-hidden">
          <img
            src={image}
            alt={name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          {offer && (
            <div className="absolute bottom-2 left-2">
              <Badge className="gradient-primary text-primary-foreground border-0 font-bold text-xs">{offer}</Badge>
            </div>
          )}
        </div>
        <div className="p-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-heading font-semibold text-foreground truncate">{name}</h3>
            <div className="flex items-center gap-1 bg-green-600 text-primary-foreground px-1.5 py-0.5 rounded-md text-xs font-bold shrink-0">
              <Star className="h-3 w-3 fill-current" />
              {rating}
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1 truncate">{cuisine.join(", ")}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{deliveryTime}</span>
            <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{distance}</span>
            <span>{priceRange}</span>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default RestaurantCard;
