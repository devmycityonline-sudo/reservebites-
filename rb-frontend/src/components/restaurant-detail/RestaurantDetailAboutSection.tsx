import { Clock, Leaf, MapPin, Star } from "lucide-react";

import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { cn } from "@/lib/utils";
import type { PublicBranch, RestaurantDetail } from "@/types/customer";

import { RD_CARD, RD_PEACH } from "./restaurantDetailTheme";
import { formatTodayHoursLabel } from "./restaurantDetailUtils";

type RestaurantDetailAboutSectionProps = {
  restaurant: RestaurantDetail;
  selectedBranch: PublicBranch | null;
  className?: string;
  compact?: boolean;
};

function outletBadge(restaurant: RestaurantDetail): string | null {
  if (restaurant.pure_veg === true || restaurant.outlet_type === "pure_veg") return "Pure Veg";
  if (restaurant.outlet_type === "non_veg") return "Non-Veg";
  if (restaurant.outlet_type === "both") return "Veg & Non-Veg";
  return null;
}

export function RestaurantDetailAboutSection({
  restaurant,
  selectedBranch,
  className,
  compact = false,
}: RestaurantDetailAboutSectionProps) {
  const description = restaurant.description?.trim();
  const ratingSummary = formatRestaurantRatingSummary(restaurant.avg_rating, restaurant.review_count);
  const hours =
    formatTodayHoursLabel(selectedBranch?.operating_hours) ??
    formatTodayHoursLabel(restaurant.operating_hours);
  const vegBadge = outletBadge(restaurant);
  const cuisines = restaurant.cuisine_types ?? [];
  const address =
    selectedBranch?.address_line1 ||
    selectedBranch?.address ||
    restaurant.address_line1 ||
    [restaurant.locality, restaurant.city].filter(Boolean).join(", ");

  return (
    <section className={cn(RD_CARD, compact ? "p-3.5" : "p-4 sm:p-5", className)}>
      <h3 className={cn("font-bold text-gray-900", compact ? "text-sm" : "text-lg")}>About Us</h3>
      {!compact ? (
        <p className="mt-1 text-sm font-medium text-gray-600">{restaurant.name}</p>
      ) : null}
      {description ? (
        <p
          className={cn(
            "mt-1.5 text-sm leading-relaxed text-gray-600",
            compact && "line-clamp-3",
          )}
        >
          {description}
        </p>
      ) : (
        <p className={cn("mt-1.5 text-sm leading-relaxed text-gray-500", compact && "line-clamp-2")}>
          Discover the menu and order your favorites from {restaurant.name}
          {selectedBranch?.name ? ` — ${selectedBranch.name}` : ""}.
        </p>
      )}

      <div className={cn("flex flex-wrap gap-1.5", compact ? "mt-2.5" : "mt-4 gap-2")}>
        {ratingSummary.hasReviews ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1E8] px-2 py-0.5 text-[11px] font-medium text-[#C45A1A]">
            <Star className="h-3 w-3 fill-[#FF5722] text-[#FF5722]" />
            {ratingSummary.avgText} {ratingSummary.countText}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-500">
            <Star className="h-3 w-3 text-[#FF5722]" />
            No reviews yet
          </span>
        )}
        {vegBadge ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-800">
            <Leaf className="h-3 w-3" />
            {vegBadge}
          </span>
        ) : null}
        {cuisines.slice(0, compact ? 2 : 4).map((cuisine) => (
          <span key={cuisine} className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", RD_PEACH)}>
            {cuisine}
          </span>
        ))}
        {hours ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
            <Clock className="h-3 w-3 text-[#FF5722]" />
            {hours}
          </span>
        ) : null}
        {address && !compact ? (
          <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
            <MapPin className="h-3 w-3 shrink-0 text-[#FF5722]" />
            <span className="truncate">{address}</span>
          </span>
        ) : null}
      </div>
    </section>
  );
}
