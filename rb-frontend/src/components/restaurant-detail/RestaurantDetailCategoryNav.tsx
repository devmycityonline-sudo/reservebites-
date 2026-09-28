import { cn } from "@/lib/utils";

import { RD_ACCENT, RD_CARD, RD_STICKY_TOP, RECOMMENDED_CATEGORY_ID } from "./restaurantDetailTheme";
import {
  formatCategoryNavLabel,
  getCategoryNavIcon,
  RecommendedNavIcon,
} from "./restaurantDetailUtils";

export type CategoryNavTab = {
  id: string;
  name: string;
};

type RestaurantDetailCategoryNavProps = {
  tabs: CategoryNavTab[];
  activeTabId: string;
  onSelect: (tabId: string) => void;
  showRecommended?: boolean;
  orderingDisabled?: boolean;
  variant: "sidebar" | "bar";
  className?: string;
};

function CategoryNavButton({
  tab,
  active,
  orderingDisabled,
  onSelect,
  layout,
}: {
  tab: CategoryNavTab;
  active: boolean;
  orderingDisabled?: boolean;
  onSelect: () => void;
  layout: "sidebar" | "bar";
}) {
  const isRecommended = tab.id === RECOMMENDED_CATEGORY_ID;
  const Icon = isRecommended ? RecommendedNavIcon : getCategoryNavIcon(tab.name);
  const label = isRecommended ? "Recommended" : formatCategoryNavLabel(tab.name);

  if (layout === "bar") {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
          orderingDisabled
            ? active
              ? "bg-gray-700 text-white"
              : "bg-white text-gray-600 shadow-sm"
            : active
              ? "bg-[#FF5722] text-white shadow-sm"
              : "bg-white text-gray-600 shadow-sm hover:bg-gray-50 hover:text-gray-900",
        )}
      >
        <Icon className={cn("h-3.5 w-3.5", active && !orderingDisabled ? "text-white" : "text-gray-500")} />
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors",
        orderingDisabled
          ? active
            ? "bg-gray-200 text-gray-800"
            : "text-gray-500 hover:bg-gray-50"
          : active
            ? "bg-[#FF5722] font-semibold text-white shadow-sm"
            : "text-gray-600 hover:bg-gray-50 hover:text-gray-900",
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          active && !orderingDisabled ? "text-white" : "text-gray-500",
        )}
      />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function RestaurantDetailCategoryNav({
  tabs,
  activeTabId,
  onSelect,
  showRecommended = false,
  orderingDisabled = false,
  variant,
  className,
}: RestaurantDetailCategoryNavProps) {
  const navTabs = showRecommended
    ? [{ id: RECOMMENDED_CATEGORY_ID, name: "Recommended" }, ...tabs]
    : tabs;

  if (variant === "bar") {
    if (navTabs.length === 0) return null;

    return (
      <div
        className={cn(
          "sticky z-10 -mx-1 mb-4 overflow-x-auto px-1 pb-1 scrollbar-hide lg:hidden",
          RD_STICKY_TOP,
          className,
        )}
      >
        <div className="flex w-max gap-2">
          {navTabs.map((tab) => (
            <CategoryNavButton
              key={tab.id}
              tab={tab}
              active={activeTabId === tab.id}
              orderingDisabled={orderingDisabled}
              onSelect={() => onSelect(tab.id)}
              layout="bar"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <nav
      className={cn(
        RD_CARD,
        "sticky hidden self-start p-3 lg:block",
        RD_STICKY_TOP,
        className,
      )}
      aria-label="Menu categories"
      style={{ ["--rd-accent" as string]: RD_ACCENT }}
    >
      <p className="px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
        Categories
      </p>
      {navTabs.length === 0 ? (
        <p className="px-2 py-3 text-xs leading-5 text-gray-400">
          No categories match this diet filter.
        </p>
      ) : (
        <div className="space-y-1">
          {navTabs.map((tab) => (
            <CategoryNavButton
              key={tab.id}
              tab={tab}
              active={activeTabId === tab.id}
              orderingDisabled={orderingDisabled}
              onSelect={() => onSelect(tab.id)}
              layout="sidebar"
            />
          ))}
        </div>
      )}
    </nav>
  );
}
