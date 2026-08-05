import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMagneticScrollSnap } from "@/hooks/useMagneticScrollSnap";
import { cn } from "@/lib/utils";

const ARROW_SLOT_PX = 40;

type HomeScrollRailProps = {
  children: ReactNode;
  className?: string;
  /** Trailing “See all” chip inside the scroll track */
  seeAll?: {
    label: string;
    onClick: () => void;
  };
  showArrows?: boolean;
  /** Fires when offer cards fill the visible row (overflow or ~full width). */
  onOverflowChange?: (fillsRow: boolean) => void;
  "aria-label"?: string;
};

/**
 * Horizontal home rail: proximity snap + magnetic settle + edge fade + desktop arrows.
 * Arrows sit outside the track (like delivery live offers) so prev/next stay clickable.
 */
export default function HomeScrollRail({
  children,
  className,
  seeAll,
  showArrows = true,
  onOverflowChange,
  "aria-label": ariaLabel,
}: HomeScrollRailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [overflows, setOverflows] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = ref.current;
    if (!el) {
      setCanLeft(false);
      setCanRight(false);
      setOverflows(false);
      onOverflowChange?.(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const nextOverflows = scrollWidth > clientWidth + 2;
    const nextCanLeft = scrollLeft > 2;
    const nextCanRight = scrollLeft + clientWidth < scrollWidth - 2;
    setCanLeft(nextCanLeft);
    setCanRight(nextCanRight);
    setOverflows((prev) => {
      if (prev !== nextOverflows) onOverflowChange?.(nextOverflows);
      return nextOverflows;
    });
  }, [onOverflowChange]);

  useMagneticScrollSnap(ref, [children, seeAll?.label]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    updateScrollState();
    // Recheck after layout/fonts/images settle.
    const raf = window.requestAnimationFrame(() => updateScrollState());
    el.addEventListener("scroll", updateScrollState, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScrollState) : null;
    ro?.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      window.cancelAnimationFrame(raf);
      el.removeEventListener("scroll", updateScrollState);
      ro?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, children, seeAll?.label]);

  const scrollByPage = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const amount = Math.max(el.clientWidth * 0.75, 160);
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const next = Math.min(max, Math.max(0, el.scrollLeft + dir * amount));
    if (Math.abs(next - el.scrollLeft) < 1) return;
    // Keep magnetic snap from reversing mid-animation on arrow clicks.
    el.dataset.programmaticScroll = "1";
    el.scrollTo({ left: next, behavior: "smooth" });
    window.setTimeout(() => {
      delete el.dataset.programmaticScroll;
      updateScrollState();
    }, 420);
  };

  const showArrowControls = showArrows;

  return (
    <div className={cn("group/rail relative", className)}>
      <div className="flex w-full items-center gap-1">
        {showArrowControls ? (
          <div className="flex shrink-0 items-center justify-center" style={{ width: ARROW_SLOT_PX }}>
            <button
              type="button"
              aria-label="Scroll left"
              disabled={!canLeft}
              onClick={() => scrollByPage(-1)}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md",
                "rb-focus-ring home-ease transition-[background-color,opacity,box-shadow,color] duration-200",
                canLeft
                  ? "opacity-100 hover:bg-brand-soft hover:text-brand-deep hover:shadow-lg"
                  : "cursor-not-allowed opacity-35",
              )}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
          </div>
        ) : null}

        <div
          className={cn(
            "relative min-w-0 flex-1",
            overflows &&
              "[mask-image:linear-gradient(to_right,transparent_0%,black_2%,black_98%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_2%,black_98%,transparent_100%)]",
          )}
        >
          <div
            ref={ref}
            className={cn(
              "overflow-x-auto overflow-y-hidden pb-rb-1",
              "snap-x snap-proximity scroll-smooth scrollbar-hide",
              "[-webkit-overflow-scrolling:touch]",
            )}
            aria-label={ariaLabel}
          >
            <div className="flex w-max gap-rb-3 pr-rb-4">
              {children}
              {seeAll ? (
                <button
                  type="button"
                  data-magnetic
                  onClick={seeAll.onClick}
                  className={cn(
                    "flex w-28 shrink-0 snap-center flex-col items-center justify-center gap-1 rounded-xl",
                    "border border-dashed border-brand-orange/40 bg-brand-cream px-rb-2 text-center",
                    "rb-focus-ring home-ease transition-[background-color,border-color,box-shadow] duration-200",
                    "hover:border-brand-deep hover:bg-brand-soft hover:shadow-sm",
                  )}
                >
                  <span className="text-sm font-bold text-brand-deep">{seeAll.label}</span>
                  <span className="text-[11px] text-muted-foreground">View more →</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {showArrowControls ? (
          <div className="flex shrink-0 items-center justify-center" style={{ width: ARROW_SLOT_PX }}>
            <button
              type="button"
              aria-label="Scroll right"
              disabled={!canRight}
              onClick={() => scrollByPage(1)}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md",
                "rb-focus-ring home-ease transition-[background-color,opacity,box-shadow,color] duration-200",
                canRight
                  ? "opacity-100 hover:bg-brand-soft hover:text-brand-deep hover:shadow-lg"
                  : "cursor-not-allowed opacity-35",
              )}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
