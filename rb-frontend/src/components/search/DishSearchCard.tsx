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
  variant?: "default" | "carousel";
  onAdd: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
};

function DishActionControls({
  dish,
  quantity,
  isLoading,
  inCart,
  fullWidth,
  onAdd,
  onIncrease,
  onDecrease,
}: {
  dish: MenuItemSearchResult;
  quantity: number;
  isLoading: boolean;
  inCart: boolean;
  fullWidth?: boolean;
  onAdd: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
}) {
  if (inCart) {
    return (
      <div
        className={cn(
          "flex items-center justify-center gap-2 rounded-xl border border-[#FF5722]/20 bg-[#FF5722]/5 p-1",
          fullWidth && "w-full",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg text-[#FF5722] hover:bg-[#FF5722]/10"
          disabled={isLoading}
          onClick={onDecrease}
          aria-label={`Decrease ${dish.name} quantity`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <span className="min-w-[1.5rem] text-center text-sm font-bold text-[#FF5722]">
          {isLoading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : quantity}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg text-[#FF5722] hover:bg-[#FF5722]/10"
          disabled={isLoading}
          onClick={onIncrease}
          aria-label={`Increase ${dish.name} quantity`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      className={cn(
        "h-9 bg-[#FF5722] text-xs font-semibold text-white shadow-sm hover:bg-[#e64a19] sm:text-sm",
        fullWidth ? "w-full rounded-xl" : "rounded-full px-5 shadow-md transition-transform hover:scale-105 active:scale-95",
      )}
      disabled={isLoading}
      onClick={onAdd}
    >
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "ADD"}
    </Button>
  );
}

const DishSearchCard = ({
  dish,
  quantity,
  isLoading = false,
  variant = "default",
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
  const isCarousel = variant === "carousel";
  const ratingSummary = formatRestaurantRatingSummary(
    dish.restaurant_avg_rating,
    dish.restaurant_review_count,
  );

  const stopCardNav = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const dishDetailPath = getRestaurantDetailPath(dish.restaurant_slug, dish.branch_id, {
    item: dish.id,
  });

  return (
    <article
      className={cn(
        "group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-orange-100/80 bg-card shadow-sm transition-all duration-200",
        isCarousel ? "min-w-0 shrink-0" : "min-w-[140px] shrink-0",
        !isCarousel && "hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10",
      )}
    >
      <Link to={dishDetailPath} className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-muted">
        <img
          src={image}
          alt={dish.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/35 to-transparent sm:h-16" />
        <div className="absolute left-2 top-2 sm:left-3 sm:top-3">
          <FoodTypeBadge foodType={dish.food_type} />
        </div>
        {dish.prep_time_minutes && !isCarousel ? (
          <div className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm sm:right-3 sm:top-3 sm:text-[11px]">
            <Clock className="h-3 w-3" />
            {dish.prep_time_minutes} min
          </div>
        ) : null}

        {!isCarousel ? (
          <div className="absolute bottom-3 right-3" onClick={stopCardNav}>
            <DishActionControls
              dish={dish}
              quantity={quantity}
              isLoading={isLoading}
              inCart={inCart}
              onAdd={onAdd}
              onIncrease={onIncrease}
              onDecrease={onDecrease}
            />
          </div>
        ) : null}
      </Link>

      <div className={cn("flex min-h-0 flex-1 flex-col", isCarousel ? "p-2.5 sm:p-3" : "p-4")}>
        <Link to={dishDetailPath}>
          <h3
            className={cn(
              "line-clamp-2 min-h-[2.5em] font-heading font-semibold leading-snug text-foreground",
              isCarousel ? "text-xs sm:text-sm lg:text-base" : "text-base",
            )}
          >
            {dish.name}
          </h3>
        </Link>
        <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground sm:text-[11px] lg:text-xs">
          {dish.category_name}
        </p>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:mt-1.5 sm:gap-x-2">
          <span
            className={cn(
              "whitespace-nowrap font-bold text-foreground",
              isCarousel ? "text-sm sm:text-base lg:text-lg" : "text-lg",
            )}
          >
            {formatDishPrice(dish.price)}
          </span>
          {showDiscount ? (
            <span className="whitespace-nowrap text-xs text-muted-foreground line-through sm:text-sm">
              {formatDishPrice(dish.base_price)}
            </span>
          ) : null}
        </div>

        {dish.needs_customization ? (
          <p className="mt-1 text-[10px] font-medium text-muted-foreground sm:text-[11px]">Customizable</p>
        ) : null}

        <Link
          to={dishDetailPath}
          className={cn(
            "mt-1.5 flex items-center justify-between gap-1.5 rounded-lg border border-orange-100 bg-orange-50/50 px-2 py-1 transition-colors hover:border-[#FF5722]/30 hover:bg-orange-50 sm:mt-2 sm:gap-2 sm:px-2.5 sm:py-1.5 lg:py-2",
            isCarousel && "mt-auto",
          )}
        >
          <span className="flex min-w-0 items-center gap-1 sm:gap-1.5 lg:gap-2">
            {logo ? (
              <img
                src={logo}
                alt=""
                className="h-5 w-5 shrink-0 rounded-md border border-orange-100 object-cover sm:h-6 sm:w-6 lg:h-7 lg:w-7"
              />
            ) : (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#FF5722]/10 text-[9px] font-bold text-[#FF5722] sm:h-6 sm:w-6 sm:text-[10px] lg:h-7 lg:w-7 lg:text-xs">
                {dish.restaurant_name.charAt(0)}
              </span>
            )}
            <span className="truncate text-[10px] font-semibold text-[#FF5722] sm:text-[11px] lg:text-xs">
              {dish.restaurant_name}
            </span>
          </span>
          {ratingSummary.hasReviews ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded-md bg-green-600 px-1 py-0.5 text-[8px] font-bold text-primary-foreground sm:px-1.5 sm:text-[9px] lg:text-[10px]">
              <Star className="h-2.5 w-2.5 fill-current" />
              {ratingSummary.avgText}
            </span>
          ) : null}
        </Link>

        {isCarousel ? (
          <div className="mt-2 w-full sm:mt-3" onClick={stopCardNav}>
            <DishActionControls
              dish={dish}
              quantity={quantity}
              isLoading={isLoading}
              inCart={inCart}
              fullWidth
              onAdd={onAdd}
              onIncrease={onIncrease}
              onDecrease={onDecrease}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
};

export default DishSearchCard;
