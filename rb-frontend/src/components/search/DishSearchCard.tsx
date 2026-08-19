import { Link } from "react-router-dom";
import { Clock, Loader2, Minus, Plus, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getMenuItemImage, MENU_ITEM_IMAGE_FALLBACK } from "@/lib/menuItemImage";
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

function formatSearchDishPrice(dish: MenuItemSearchResult): string {
  const formatted = formatDishPrice(dish.price);
  return dish.price_from ? `From ${formatted}` : formatted;
}

function FoodTypeBadge({ foodType }: { foodType: FoodType }) {
  const veg = isVegFoodType(foodType);
  const egg = foodType === "egg";
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border bg-white/95 shadow-sm",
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
  /** Service mode for restaurant deep-link (e.g. delivery). */
  mode?: string;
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
  compact,
  onAdd,
  onIncrease,
  onDecrease,
}: {
  dish: MenuItemSearchResult;
  quantity: number;
  isLoading: boolean;
  inCart: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  onAdd: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
}) {
  if (inCart) {
    return (
      <div
        className={cn(
          "flex items-center justify-center gap-1.5 rounded-full border border-brand-orange/25 bg-white p-0.5 shadow-sm",
          fullWidth && "w-full",
          compact ? "h-8" : "h-9",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn(
            "shrink-0 rounded-full text-brand-deep hover:bg-brand-soft",
            compact ? "h-7 w-7" : "h-8 w-8",
          )}
          disabled={isLoading}
          onClick={onDecrease}
          aria-label={`Decrease ${dish.name} quantity`}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="min-w-[1.25rem] text-center text-sm font-bold text-brand-deep">
          {isLoading ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : quantity}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn(
            "shrink-0 rounded-full text-brand-deep hover:bg-brand-soft",
            compact ? "h-7 w-7" : "h-8 w-8",
          )}
          disabled={isLoading}
          onClick={onIncrease}
          aria-label={`Increase ${dish.name} quantity`}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      className={cn(
        "bg-brand-orange font-bold uppercase tracking-wide text-white shadow-md shadow-brand-orange/25",
        "hover:bg-brand-deep motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]",
        fullWidth ? "w-full rounded-full" : "rounded-full px-5",
        compact ? "h-8 text-[11px]" : "h-9 text-xs sm:text-sm",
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
  mode,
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
    ...(mode ? { mode } : {}),
  });

  if (isCarousel) {
    return (
      <article className="group flex h-full min-w-0 flex-col">
        {/* Image + floating ADD */}
        <div className="relative">
          <Link
            to={dishDetailPath}
            className="relative block aspect-[5/4] w-full overflow-hidden rounded-[1.25rem] bg-muted shadow-[0_10px_28px_rgba(15,23,42,0.1)] ring-1 ring-black/[0.04]"
          >
            <img
              src={image}
              alt={dish.name}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 motion-safe:group-hover:scale-[1.04]"
              onError={(e) => {
                if (e.currentTarget.src !== MENU_ITEM_IMAGE_FALLBACK) {
                  e.currentTarget.src = MENU_ITEM_IMAGE_FALLBACK;
                }
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10" />
            <div className="absolute left-2.5 top-2.5">
              <FoodTypeBadge foodType={dish.food_type} />
            </div>
            {showDiscount ? (
              <span className="absolute left-2.5 bottom-2.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-brand-deep shadow-sm backdrop-blur-sm">
                {Math.round(Number(dish.discount_percent))}% OFF
              </span>
            ) : null}
          </Link>

          {/* Floating action — overlaps image bottom-right */}
          <div
            className="absolute -bottom-4 right-2.5 z-10"
            onClick={stopCardNav}
          >
            {inCart ? (
              <div className="flex h-9 items-center gap-0.5 rounded-xl border border-brand-orange/20 bg-white px-1 shadow-lg shadow-black/10">
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-brand-deep hover:bg-brand-soft disabled:opacity-50"
                  disabled={isLoading}
                  onClick={onDecrease}
                  aria-label={`Decrease ${dish.name} quantity`}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[1.25rem] text-center text-sm font-bold text-brand-deep">
                  {isLoading ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : quantity}
                </span>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-brand-deep hover:bg-brand-soft disabled:opacity-50"
                  disabled={isLoading}
                  onClick={onIncrease}
                  aria-label={`Increase ${dish.name} quantity`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isLoading}
                onClick={onAdd}
                className={cn(
                  "inline-flex h-9 min-w-[4.5rem] items-center justify-center gap-0.5 rounded-xl",
                  "bg-white px-3 text-xs font-extrabold tracking-wide text-brand-orange",
                  "shadow-lg shadow-black/12 ring-1 ring-brand-orange/20",
                  "transition-[transform,background-color,color] duration-200",
                  "hover:bg-brand-orange hover:text-white",
                  "motion-safe:active:scale-95 disabled:opacity-60",
                  "rb-focus-ring",
                )}
                aria-label={`Add ${dish.name} to cart`}
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    ADD
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Text block */}
        <div className="flex flex-1 flex-col gap-1 px-0.5 pb-1 pt-6">
          <Link to={dishDetailPath} className="min-w-0">
            <h3 className="line-clamp-2 min-h-[2.4em] font-heading text-[13px] font-bold leading-snug text-slate-900 sm:text-sm">
              {dish.name}
            </h3>
          </Link>

          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-sm font-extrabold text-slate-900">{formatSearchDishPrice(dish)}</span>
            {showDiscount ? (
              <span className="text-[11px] text-slate-400 line-through">
                {formatDishPrice(dish.base_price)}
              </span>
            ) : null}
          </div>

          <Link
            to={dishDetailPath}
            className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500 transition-colors hover:text-brand-deep"
          >
            {logo ? (
              <img
                src={logo}
                alt=""
                className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-black/5"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[8px] font-bold text-brand-deep">
                {dish.restaurant_name.charAt(0)}
              </span>
            )}
            <span className="truncate font-medium">{dish.restaurant_name}</span>
            {ratingSummary.hasReviews ? (
              <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-semibold text-emerald-700">
                <Star className="h-2.5 w-2.5 fill-emerald-600 text-emerald-600" />
                {ratingSummary.avgText}
              </span>
            ) : null}
          </Link>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-orange-100/80 bg-card shadow-sm transition-all duration-200",
        "min-w-[140px] shrink-0 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10",
      )}
    >
      <Link
        to={dishDetailPath}
        className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-muted"
      >
        <img
          src={image}
          alt={dish.name}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            if (e.currentTarget.src !== MENU_ITEM_IMAGE_FALLBACK) {
              e.currentTarget.src = MENU_ITEM_IMAGE_FALLBACK;
            }
          }}
        />
        <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/35 to-transparent sm:h-14" />
        <div className="absolute left-2 top-2 sm:left-2.5 sm:top-2.5">
          <FoodTypeBadge foodType={dish.food_type} />
        </div>
        {dish.prep_time_minutes ? (
          <div className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm sm:right-3 sm:top-3 sm:text-[11px]">
            <Clock className="h-3 w-3" />
            {dish.prep_time_minutes} min
          </div>
        ) : null}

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
      </Link>

      <div className="flex min-h-0 flex-1 flex-col gap-1 p-4">
        <Link to={dishDetailPath} className="min-w-0">
          <h3 className="line-clamp-2 min-h-[2.5em] font-heading text-base font-semibold leading-snug text-foreground">
            {dish.name}
          </h3>
        </Link>
        <p className="line-clamp-1 text-[11px] text-muted-foreground sm:text-xs">
          {dish.category_name}
        </p>

        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span className="whitespace-nowrap text-lg font-bold text-foreground">
            {formatSearchDishPrice(dish)}
          </span>
          {showDiscount ? (
            <span className="whitespace-nowrap text-xs text-muted-foreground line-through">
              {formatDishPrice(dish.base_price)}
            </span>
          ) : null}
        </div>

        {dish.needs_customization ? (
          <p className="text-[10px] font-medium text-muted-foreground sm:text-[11px]">Customizable</p>
        ) : null}

        <div className="mt-auto flex flex-col gap-2 pt-2">
          <Link
            to={dishDetailPath}
            className="flex items-center justify-between gap-1.5 rounded-lg border border-orange-100 bg-orange-50/60 px-2 py-1.5 transition-colors hover:border-brand-orange/30 hover:bg-brand-soft"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {logo ? (
                <img
                  src={logo}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-md border border-orange-100 object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-soft text-[9px] font-bold text-brand-deep">
                  {dish.restaurant_name.charAt(0)}
                </span>
              )}
              <span className="truncate text-[11px] font-semibold text-brand-deep">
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
      </div>
    </article>
  );
};

export default DishSearchCard;
