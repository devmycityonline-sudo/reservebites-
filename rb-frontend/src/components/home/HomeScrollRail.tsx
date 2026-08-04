import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMagneticScrollSnap } from "@/hooks/useMagneticScrollSnap";
import { cn } from "@/lib/utils";

type HomeScrollRailProps = {
  children: ReactNode;
  className?: string;
  /** Trailing “See all” chip inside the scroll track */
  seeAll?: {
    label: string;
    onClick: () => void;
  };
  showArrows?: boolean;
  "aria-label"?: string;
};

/**
 * Horizontal home rail: proximity snap + magnetic settle + edge fade + desktop arrows.
 */
export default function HomeScrollRail({
  children,
  className,
  seeAll,
  showArrows = true,
  "aria-label": ariaLabel,
}: HomeScrollRailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = ref.current;
    if (!el) {
      setCanLeft(false);
      setCanRight(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanLeft(scrollLeft > 2);
    setCanRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useMagneticScrollSnap(ref, [children, seeAll?.label]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    updateArrows();
    el.addEventListener("scroll", updateArrows, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateArrows) : null;
    ro?.observe(el);
    window.addEventListener("resize", updateArrows);
    return () => {
      el.removeEventListener("scroll", updateArrows);
      ro?.disconnect();
      window.removeEventListener("resize", updateArrows);
    };
  }, [updateArrows, children]);

  const scrollByPage = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const amount = Math.max(el.clientWidth * 0.75, 160);
    el.scrollBy({ left: dir * amount, behavior: "smooth" });
  };

  return (
    <div className={cn("group/rail relative", className)}>
      <div
        className={cn(
          "relative",
          "[mask-image:linear-gradient(to_right,transparent_0%,black_3%,black_92%,transparent_100%)]",
          "[-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_3%,black_92%,transparent_100%)]",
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
          <div className="flex w-max gap-rb-3 pr-rb-8">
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

      {showArrows ? (
        <>
          <button
            type="button"
            aria-label="Scroll left"
            disabled={!canLeft}
            onClick={() => scrollByPage(-1)}
            className={cn(
              "absolute left-0 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center",
              "rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md md:flex",
              "rb-focus-ring home-ease transition-[background-color,opacity,box-shadow,color] duration-200",
              "hover:bg-brand-soft hover:text-brand-deep hover:shadow-lg",
              canLeft ? "opacity-100" : "pointer-events-none opacity-30",
            )}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Scroll right"
            disabled={!canRight}
            onClick={() => scrollByPage(1)}
            className={cn(
              "absolute right-0 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center",
              "rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md md:flex",
              "rb-focus-ring home-ease transition-[background-color,opacity,box-shadow,color] duration-200",
              "hover:bg-brand-soft hover:text-brand-deep hover:shadow-lg",
              canRight ? "opacity-100" : "pointer-events-none opacity-30",
            )}
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </>
      ) : null}
    </div>
  );
}
