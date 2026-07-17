import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FolderOpen, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { MenuCategory } from "@/types/menu";
import { cn } from "@/lib/utils";

export const ALL_MENU_ITEMS_CATEGORY_ID = -1;

type MenuCategoryPickerProps = {
  categories: MenuCategory[];
  activeCategoryId: number;
  onSelectCategory: (categoryId: number) => void;
  itemCountByCategoryId: Record<number, number>;
  totalItemCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  loading?: boolean;
};

function sortCategories(categories: MenuCategory[]): MenuCategory[] {
  return [...categories].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });
}

export function MenuCategoryPicker({
  categories,
  activeCategoryId,
  onSelectCategory,
  itemCountByCategoryId,
  totalItemCount,
  searchQuery,
  onSearchChange,
  loading = false,
}: MenuCategoryPickerProps) {
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);

  const sortedCategories = useMemo(() => sortCategories(categories), [categories]);
  const isSearchActive = searchQuery.trim().length > 0;

  const scrollBy = (direction: -1 | 1) => {
    if (!scrollEl) return;
    scrollEl.scrollBy({ left: direction * 220, behavior: "smooth" });
  };

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600">
          <FolderOpen className="h-4 w-4 text-orange-500" />
          Categories
        </span>
        <div className="relative w-full min-w-[10rem] sm:w-44">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search menu…"
            className="h-8 rounded-lg border-slate-200 bg-white pl-8 pr-8 text-xs"
            disabled={loading}
            aria-label="Search categories and products"
          />
          {isSearchActive ? (
            <button
              type="button"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative min-w-0 flex-1">
        {sortedCategories.length > 3 ? (
          <>
            <button
              type="button"
              className="absolute left-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-slate-200 bg-white p-0.5 text-slate-500 shadow-sm hover:bg-slate-50 md:inline-flex"
              onClick={() => scrollBy(-1)}
              aria-label="Scroll categories left"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="absolute right-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-slate-200 bg-white p-0.5 text-slate-500 shadow-sm hover:bg-slate-50 md:inline-flex"
              onClick={() => scrollBy(1)}
              aria-label="Scroll categories right"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </>
        ) : null}

        <div
          ref={setScrollEl}
          className={cn(
            "flex gap-1.5 overflow-x-auto pb-0.5",
            sortedCategories.length > 3 && "md:px-7",
          )}
        >
          <CategoryChip
            label="All"
            count={totalItemCount}
            active={activeCategoryId === ALL_MENU_ITEMS_CATEGORY_ID}
            disabled={loading}
            onClick={() => onSelectCategory(ALL_MENU_ITEMS_CATEGORY_ID)}
          />
          {sortedCategories.length === 0 ? (
            <span className="self-center px-2 text-xs whitespace-nowrap text-slate-500">No match</span>
          ) : (
            sortedCategories.map((category) => (
              <CategoryChip
                key={category.id}
                label={category.name}
                count={itemCountByCategoryId[category.id] ?? 0}
                active={activeCategoryId === category.id}
                disabled={loading}
                onClick={() => onSelectCategory(category.id)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function CategoryChip({
  label,
  count,
  active,
  disabled,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
        active
          ? "border-orange-500 bg-orange-500 text-white shadow-sm"
          : "border-slate-200 bg-white text-slate-700 hover:border-orange-200 hover:bg-orange-50/60",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <span className="max-w-[5.5rem] truncate capitalize sm:max-w-[8rem]">{label}</span>
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums",
          active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600",
        )}
      >
        {count}
      </span>
    </button>
  );
}
