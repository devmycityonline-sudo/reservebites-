import { Link } from "react-router-dom";
import { Clock, Loader2, Minus, Plus, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getMenuItemImage } from "@/lib/menuItemImage";
import { getRestaurantDetailPath } from "@/lib/restaurantBranch";
import { getRestaurantLogoUrl } from "@/lib/restaurantImage";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import type { FoodType, MenuItemSearchResult } from "@/types/customer";

function isVegFoodType(foodType: FoodType): boolean {
  return foodType === "veg" || foodType === "jain" || foodType === "vegan";
}

function formatDishPrice(price: string): string {
  const amount = Number(price);
  if (!Number.isFinite(amount)) return price;
  return `₹${amount.toLocaleString("en-IN")}`;
}

function FoodTypeBadge({ foodType }: { foodType: FoodType }) {
  const veg = isVegFoodType(foodType);
  const egg = foodType === "egg";
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border bg-white shadow-sm",
        veg ? "border-green-600" : egg ? "border-yellow-500" : "border-red-600",
      )}
      aria-label={veg ? "Vegetarian" : egg ? "Contains egg" : "Non-vegetarian"}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          veg ? "bg-green-600" : egg ? "bg-yellow-500" : "bg-red-600",
        )}
      />
    </span>
  );
}

type DishSearchCardProps = {
  dish: MenuItemSearchResult;
  quantity: number;
  isLoading?: boolean;
  onAdd: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
};

const DishSearchCard = ({
  dish,
  quantity,
  isLoading = false,
  onAdd,
  onIncrease,
  onDecrease,
}: DishSearchCardProps) => {
  const image = getMenuItemImage(dish.image);
  const logo = getRestaurantLogoUrl(dish.restaurant_logo);
  const showDiscount =
    Number(dish.discount_percent) > 0 &&
    Number(dish.discounted_price) < Number(dish.base_price);
  const inCart = quantity > 0;
  const ratingSummary = formatRestaurantRatingSummary(
    dish.restaurant_avg_rating,
    dish.restaurant_review_count,
  );

  const stopCardNav = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-orange-100/80 bg-card shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <img
          src={image}
          alt={dish.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/35 to-transparent" />
        <div className="absolute left-3 top-3">
          <FoodTypeBadge foodType={dish.food_type} />
        </div>
        {dish.prep_time_minutes ? (
          <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <Clock className="h-3 w-3" />
            {dish.prep_time_minutes} min
          </div>
        ) : null}

        <div className="absolute bottom-3 right-3" onClick={stopCardNav}>
          {inCart ? (
            <div className="flex items-center gap-1 rounded-full border border-[#FF5722]/20 bg-white/95 p-1 shadow-md backdrop-blur-sm transition-all">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-[#FF5722] hover:bg-[#FF5722]/10"
                disabled={isLoading}
                onClick={onDecrease}
                aria-label={`Decrease ${dish.name} quantity`}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="min-w-[1.25rem] text-center text-sm font-bold text-[#FF5722] transition-all">
                {isLoading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : quantity}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-[#FF5722] hover:bg-[#FF5722]/10"
                disabled={isLoading}
                onClick={onIncrease}
                aria-label={`Increase ${dish.name} quantity`}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-full bg-[#FF5722] px-5 text-sm font-semibold text-white shadow-md transition-transform hover:scale-105 hover:bg-[#e64a19] active:scale-95"
              disabled={isLoading}
              onClick={onAdd}
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "ADD"}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-start gap-2">
          <h3 className="line-clamp-2 flex-1 font-heading text-base font-semibold leading-snug text-foreground">
            {dish.name}
          </h3>
        </div>
        <p className="mb-2 line-clamp-1 text-xs text-muted-foreground">{dish.category_name}</p>

        <div className="mb-3 flex items-baseline gap-2">
          <span className="text-lg font-bold text-foreground">{formatDishPrice(dish.price)}</span>
          {showDiscount ? (
            <span className="text-sm text-muted-foreground line-through">
              {formatDishPrice(dish.base_price)}
            </span>
          ) : null}
        </div>

        {dish.needs_customization ? (
          <p className="mb-3 text-[11px] font-medium text-muted-foreground">Customizable</p>
        ) : null}

        <Link
          to={getRestaurantDetailPath(dish.restaurant_slug, dish.branch_id)}
          className="mt-auto flex items-center justify-between gap-2 rounded-lg border border-orange-100 bg-orange-50/50 px-2.5 py-2 transition-colors hover:border-[#FF5722]/30 hover:bg-orange-50"
        >
          <span className="flex min-w-0 items-center gap-2">
            {logo ? (
              <img
                src={logo}
                alt=""
                className="h-7 w-7 shrink-0 rounded-md border border-orange-100 object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#FF5722]/10 text-xs font-bold text-[#FF5722]">
                {dish.restaurant_name.charAt(0)}
              </span>
            )}
            <span className="truncate text-xs font-semibold text-[#FF5722]">
              {dish.restaurant_name}
            </span>
          </span>
          {ratingSummary.hasReviews ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded-md bg-green-600 px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
              <Star className="h-2.5 w-2.5 fill-current" />
              {ratingSummary.avgText}
            </span>
          ) : null}
        </Link>
      </div>
    </article>
  );
};

export default DishSearchCard;
