import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import DishSearchCard from "@/components/search/DishSearchCard";
import { cn } from "@/lib/utils";
import {
  DISH_CARD_GAP_PX,
  getDishCardGap,
  getDishCardWidth,
  getDishCarouselPageScrollLeft,
  getDishPageWidth,
  getVisibleDishCount,
} from "@/lib/dishCarouselLayout";
import type { MenuItemSearchResult } from "@/types/customer";

type DeliveryDishCarouselProps = {
  dishes: MenuItemSearchResult[];
  listKey: string;
  loading?: boolean;
  getQuantity: (menuItemId: number) => number;
  actionLoadingId: number | null;
  onAdd: (dish: MenuItemSearchResult) => void;
  onIncrease: (dish: MenuItemSearchResult) => void;
  onDecrease: (dish: MenuItemSearchResult) => void;
};

const ARROW_COLUMN_PX = 40;

export function DeliveryDishCarousel({
  dishes,
  listKey,
  loading = false,
  getQuantity,
  actionLoadingId,
  onAdd,
  onIncrease,
  onDecrease,
}: DeliveryDishCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const visibleCountRef = useRef(getVisibleDishCount(typeof window !== "undefined" ? window.innerWidth : 1024));

  const [dishCardWidth, setDishCardWidth] = useState(0);
  const [cardGap, setCardGap] = useState(DISH_CARD_GAP_PX);
  const [visibleCount, setVisibleCount] = useState(() =>
    typeof window !== "undefined" ? getVisibleDishCount(window.innerWidth) : 5,
  );
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);

  const pageWidth = dishCardWidth > 0 ? getDishPageWidth(dishCardWidth, visibleCount, cardGap) : 0;

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 1);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 1);
  }, []);

  const updateLayout = useCallback(() => {
    const el = scrollRef.current;
    const viewportWidth = window.innerWidth;
    const nextVisibleCount = getVisibleDishCount(viewportWidth);
    const nextGap = getDishCardGap(viewportWidth);

    if (!el) {
      setLayoutReady(false);
      updateScrollButtons();
      return;
    }

    const nextCardWidth = getDishCardWidth(el.clientWidth, viewportWidth) ?? 0;
    setVisibleCount(nextVisibleCount);
    setCardGap(nextGap);
    setDishCardWidth(nextCardWidth);
    setLayoutReady(nextCardWidth > 0);
    updateScrollButtons();
  }, [updateScrollButtons]);

  const resetScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    updateScrollButtons();
  }, [updateScrollButtons]);

  const scrollPage = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el || pageWidth <= 0) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const nextLeft = getDishCarouselPageScrollLeft(el.scrollLeft, direction, pageWidth, maxScrollLeft);
    el.scrollTo({ left: nextLeft, behavior: "smooth" });
  };

  useEffect(() => {
    if (loading || dishes.length === 0) return;

    resetScroll();
    updateLayout();
    const frame = requestAnimationFrame(() => {
      resetScroll();
      updateLayout();
    });

    const scrollEl = scrollRef.current;
    if (!scrollEl) return () => cancelAnimationFrame(frame);

    const handleScroll = () => updateScrollButtons();
    scrollEl.addEventListener("scroll", handleScroll, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      const nextCount = getVisibleDishCount(window.innerWidth);
      const shouldReset = nextCount !== visibleCountRef.current;
      if (shouldReset) {
        visibleCountRef.current = nextCount;
      }
      updateLayout();
      if (shouldReset) {
        resetScroll();
      }
    });

    resizeObserver.observe(scrollEl);

    return () => {
      cancelAnimationFrame(frame);
      scrollEl.removeEventListener("scroll", handleScroll);
      resizeObserver.disconnect();
    };
  }, [listKey, loading, dishes.length, resetScroll, updateLayout, updateScrollButtons]);

  if (loading) {
    return (
      <div
        className="grid gap-2 sm:gap-3 md:gap-4"
        style={{ gridTemplateColumns: `repeat(${visibleCount}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: visibleCount }).map((_, index) => (
          <div key={index} className="h-60 min-w-0 animate-pulse rounded-2xl bg-muted sm:h-64 lg:h-72" />
        ))}
      </div>
    );
  }

  if (dishes.length === 0) {
    return null;
  }

  return (
    <div
      className="flex w-full items-center"
      style={{ gap: `${cardGap}px` }}
    >
      <div
        className="flex shrink-0 items-center justify-center"
        style={{ width: `${ARROW_COLUMN_PX}px` }}
      >
        <button
          type="button"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-md transition hover:bg-gray-50",
            !canScrollLeft && "pointer-events-none invisible",
          )}
          onClick={() => scrollPage(-1)}
          aria-label="Scroll dishes left"
          tabIndex={canScrollLeft ? 0 : -1}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>

      <div className="min-w-0 flex-1 overflow-hidden">
        <div
          ref={scrollRef}
          className={cn(
            "w-full max-w-full overflow-x-auto overflow-y-hidden scrollbar-hide [-webkit-overflow-scrolling:touch]",
            !layoutReady && "opacity-0",
          )}
        >
          <div className="flex w-max pb-1" style={{ gap: `${cardGap}px` }}>
            {dishes.map((dish) => (
              <div
                key={`${dish.branch_id}-${dish.id}`}
                data-dish-card
                className="box-border shrink-0"
                style={dishCardWidth > 0 ? { width: `${dishCardWidth}px` } : undefined}
              >
                <DishSearchCard
                  variant="carousel"
                  dish={dish}
                  quantity={getQuantity(dish.id)}
                  isLoading={actionLoadingId === dish.id}
                  onAdd={() => onAdd(dish)}
                  onIncrease={() => onIncrease(dish)}
                  onDecrease={() => onDecrease(dish)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        className="flex shrink-0 items-center justify-center"
        style={{ width: `${ARROW_COLUMN_PX}px` }}
      >
        <button
          type="button"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-md transition hover:bg-gray-50",
            !canScrollRight && "pointer-events-none invisible",
          )}
          onClick={() => scrollPage(1)}
          aria-label="Scroll dishes right"
          tabIndex={canScrollRight ? 0 : -1}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
