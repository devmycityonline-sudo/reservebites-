import { Flame, Minus, Plus } from "lucide-react";
import { motion } from "framer-motion";

import {
  RestaurantDetailMenuItemRow,
  RestaurantDetailMenuSection,
} from "@/components/restaurant-detail/RestaurantDetailMenuItemRow";
import { RD_SCROLL_MT } from "@/components/restaurant-detail/restaurantDetailTheme";
import { formatComboIncludes } from "@/lib/menuItemCart";
import { formatMenuTitleCase } from "@/lib/menuDisplay";
import { isVegFoodType } from "@/lib/searchDishFilters";
import { cn } from "@/lib/utils";
import { getMenuItemImage } from "@/lib/menuItemImage";
import type { APIMenuItem } from "@/types/customer";

export type MenuCategoryTab = {
  id: string;
  name: string;
};

type RestaurantMenuDietFilterProps = {
  value: "all" | "veg" | "non_veg";
  onChange: (value: "all" | "veg" | "non_veg") => void;
  orderingDisabled?: boolean;
};

const DIET_OPTIONS = [
  { id: "all" as const, label: "All", dot: null },
  { id: "veg" as const, label: "Veg", dot: "bg-green-600" },
  { id: "non_veg" as const, label: "Non-veg", dot: "bg-red-600" },
];

export function RestaurantMenuDietFilter({
  value,
  onChange,
  orderingDisabled = false,
}: RestaurantMenuDietFilterProps) {
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-3 shadow-sm",
        orderingDisabled ? "border-gray-300 bg-gray-100" : "border-slate-200 bg-slate-50/80",
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Diet</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {DIET_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              value === option.id
                ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                : "border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:text-slate-900",
              orderingDisabled && value !== option.id && "opacity-70",
            )}
          >
            {option.dot ? <span className={cn("h-2 w-2 shrink-0 rounded-full", option.dot)} /> : null}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type RestaurantMenuCategoryTabsProps = {
  tabs: MenuCategoryTab[];
  activeTabId: string;
  onSelect: (tabId: string) => void;
  orderingDisabled?: boolean;
};

export function RestaurantMenuCategoryTabs({
  tabs,
  activeTabId,
  onSelect,
  orderingDisabled = false,
}: RestaurantMenuCategoryTabsProps) {
  return (
    <div
      className={cn(
        "sticky top-[calc(7.25rem+3rem)] z-10 rounded-xl border shadow-sm md:top-[calc(4.5rem+3rem)]",
        orderingDisabled ? "border-gray-300 bg-gray-100" : "border-slate-200 bg-white",
      )}
    >
      <p className="px-4 pt-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        Categories
      </p>
      <div className="scrollbar-hide flex gap-1 overflow-x-auto px-3 pb-2 pt-1">
        {tabs.map((tab) => {
          const active = activeTabId === tab.id;
          const label = formatMenuTitleCase(tab.name);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              className={cn(
                "inline-flex shrink-0 flex-col items-center px-4 py-1 transition-colors",
                orderingDisabled
                  ? active
                    ? "text-gray-700"
                    : "text-gray-500 hover:text-gray-600"
                  : active
                    ? "text-[#f05a28]"
                    : "text-slate-500 hover:text-slate-800",
              )}
            >
              <span className="whitespace-nowrap text-sm font-semibold">{label}</span>
              <span
                className={cn(
                  "mt-2 h-0.5 w-full rounded-full transition-colors",
                  active ? (orderingDisabled ? "bg-gray-600" : "bg-[#f05a28]") : "bg-transparent",
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function itemNeedsCustomization(item: APIMenuItem): boolean {
  return (
    item.item_type !== "combo" &&
    (item.variants.length > 0 || item.addon_groups.some((group) => group.options.length > 0))
  );
}

function menuItemDescriptionLine(item: APIMenuItem): string {
  const description = item.description?.trim();
  if (description) return description;
  if (item.item_type === "combo" && item.combo_components?.length) {
    return `Includes: ${formatComboIncludes(item.combo_components)}`;
  }
  if (itemNeedsCustomization(item)) {
    return "Customizable · variants & add-ons";
  }
  return "";
}

type RestaurantMenuItemCardProps = {
  item: APIMenuItem;
  quantity: number;
  displayPrice: string;
  orderingDisabled?: boolean;
  /** Show menu details without add-to-cart controls (e.g. dine-in browse). */
  browseOnly?: boolean;
  onAdd: () => void;
  onDecrease: () => void;
  onOpenDetail?: (item: APIMenuItem) => void;
};

export function RestaurantMenuItemCard({
  item,
  quantity,
  displayPrice,
  orderingDisabled = false,
  browseOnly = false,
  onAdd,
  onDecrease,
  onOpenDetail,
}: RestaurantMenuItemCardProps) {
  const descriptionLine = menuItemDescriptionLine(item);
  const veg = isVegFoodType(item.food_type);
  const muted = orderingDisabled && !browseOnly;
  const clickable = browseOnly && Boolean(onOpenDetail);

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={() => {
        if (clickable) onOpenDetail?.(item);
      }}
      onKeyDown={(event) => {
        if (!clickable) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpenDetail?.(item);
        }
      }}
      className={cn(
        "flex h-full min-h-[148px] flex-col rounded-2xl border shadow-sm transition-shadow hover:shadow-md",
        muted ? "border-gray-300 bg-gray-200/80" : "border-slate-200 bg-white",
        clickable && "cursor-pointer hover:border-orange-200",
      )}
    >
      <div className="flex h-full flex-1 gap-4 p-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-2 flex items-center gap-2">
            <span
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center"
              title={veg ? "Vegetarian" : "Non-vegetarian"}
            >
              <span
                className={cn(
                  "h-3 w-3 rounded-full",
                  muted ? "bg-gray-400" : veg ? "bg-green-600" : "bg-red-600",
                )}
              />
            </span>
            {item.is_featured ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-semibold",
                  muted ? "text-gray-500" : "text-[#f05a28]",
                )}
              >
                <Flame className="h-3.5 w-3.5" /> Bestseller
              </span>
            ) : null}
          </div>

          <h4
            className={cn(
              "line-clamp-2 text-base font-bold leading-snug",
              muted ? "text-gray-600" : "text-gray-900",
            )}
          >
            {item.name}
          </h4>

          <p
            className={cn(
              "mt-2 h-10 text-sm leading-5 line-clamp-2",
              descriptionLine ? (muted ? "text-gray-500" : "text-slate-500") : "text-transparent",
            )}
            title={descriptionLine || undefined}
          >
            {descriptionLine || "\u00A0"}
          </p>

          <p
            className={cn(
              "mt-auto pt-2 text-base font-bold",
              muted ? "text-gray-600" : "text-[#f05a28]",
            )}
          >
            {displayPrice}
          </p>
        </div>

        <div className="relative aspect-[5/4] w-[7.25rem] shrink-0">
          <img
            src={getMenuItemImage(item.image)}
            alt={item.name}
            className={cn(
              "absolute inset-0 h-full w-full rounded-xl object-cover",
              muted && "opacity-55 grayscale",
            )}
          />
          {!browseOnly && quantity > 0 ? (
            <div
              className={cn(
                "absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-2.5 py-1 shadow-md",
                muted ? "bg-gray-300/95" : "bg-white/95 ring-1 ring-slate-200",
              )}
            >
              <button type="button" onClick={onDecrease} aria-label={`Decrease ${item.name}`}>
                <Minus className={cn("h-3.5 w-3.5", muted ? "text-gray-600" : "text-[#f05a28]")} />
              </button>
              <span
                className={cn(
                  "min-w-[1rem] text-center text-xs font-bold",
                  muted ? "text-gray-600" : "text-[#f05a28]",
                )}
              >
                {quantity}
              </span>
              <button
                type="button"
                disabled={orderingDisabled}
                onClick={onAdd}
                aria-label={`Increase ${item.name}`}
                className={cn(orderingDisabled && "cursor-not-allowed opacity-50")}
              >
                <Plus className={cn("h-3.5 w-3.5", muted ? "text-gray-500" : "text-[#f05a28]")} />
              </button>
            </div>
          ) : null}
          {!browseOnly && quantity <= 0 ? (
            <button
              type="button"
              disabled={orderingDisabled}
              onClick={onAdd}
              className={cn(
                "absolute bottom-2 right-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-white shadow-md transition",
                orderingDisabled
                  ? "cursor-not-allowed bg-gray-500"
                  : "bg-[#f05a28] hover:brightness-110 active:scale-95",
              )}
              aria-label={`Add ${item.name}`}
            >
              <Plus className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    </motion.article>
  );
}

export type MenuCategoryGroup = {
  id: string;
  name: string;
  items: APIMenuItem[];
};

type RestaurantMenuCategorySectionProps = {
  group: MenuCategoryGroup;
  sectionRef?: (el: HTMLElement | null) => void;
  quantityByItem: Record<number, number>;
  orderingDisabled?: boolean;
  browseOnly?: boolean;
  getDisplayPrice: (item: APIMenuItem) => string;
  onAddItem: (item: APIMenuItem) => void;
  onDecreaseItem: (itemId: number) => void;
  onOpenDetail?: (item: APIMenuItem) => void;
};

export function RestaurantMenuCategorySection({
  group,
  sectionRef,
  quantityByItem,
  orderingDisabled = false,
  browseOnly = false,
  getDisplayPrice,
  onAddItem,
  onDecreaseItem,
  onOpenDetail,
}: RestaurantMenuCategorySectionProps) {
  const categoryLabel = formatMenuTitleCase(group.name);

  if (browseOnly) {
    return (
      <RestaurantDetailMenuSection
        title={categoryLabel}
        subtitle={`${group.items.length} item${group.items.length === 1 ? "" : "s"}`}
        sectionRef={sectionRef}
        className={RD_SCROLL_MT}
      >
        {group.items.map((item) => (
          <RestaurantDetailMenuItemRow
            key={item.id}
            item={item}
            quantity={0}
            displayPrice={getDisplayPrice(item)}
            orderingDisabled={orderingDisabled}
            browseOnly
            onAdd={() => onOpenDetail?.(item)}
            onDecrease={() => undefined}
            onOpen={() => onOpenDetail?.(item)}
          />
        ))}
      </RestaurantDetailMenuSection>
    );
  }

  return (
    <section ref={sectionRef} className="scroll-mt-40 space-y-4">
      <div className="px-1">
        <h3
          className={cn(
            "text-xl font-bold tracking-tight",
            orderingDisabled && !browseOnly ? "text-gray-600" : "text-gray-900",
          )}
        >
          {categoryLabel}
        </h3>
        <p className={cn("text-xs", orderingDisabled && !browseOnly ? "text-gray-500" : "text-slate-500")}>
          {group.items.length} item{group.items.length === 1 ? "" : "s"}
        </p>
      </div>
      <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2">
        {group.items.map((item) => (
          <RestaurantMenuItemCard
            key={item.id}
            item={item}
            quantity={browseOnly ? 0 : quantityByItem[item.id] || 0}
            displayPrice={getDisplayPrice(item)}
            orderingDisabled={orderingDisabled}
            browseOnly={browseOnly}
            onAdd={() => onAddItem(item)}
            onDecrease={() => onDecreaseItem(item.id)}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </div>
    </section>
  );
}
