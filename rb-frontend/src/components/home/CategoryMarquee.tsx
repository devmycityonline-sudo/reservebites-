import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { MarqueeCategory } from "@/services/customerApi";

const CATEGORY_PLACEHOLDER =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";

type CategoryMarqueeProps = {
  categories: MarqueeCategory[];
  onCategoryClick: (categoryName: string) => void;
};

type ChipProps = {
  category: MarqueeCategory;
  onClick?: () => void;
  interactive?: boolean;
};

const CategoryChip = ({ category, onClick, interactive = true }: ChipProps) => (
  <button
    type="button"
    tabIndex={interactive ? 0 : -1}
    aria-hidden={interactive ? undefined : true}
    onClick={onClick}
    className="group flex w-20 shrink-0 flex-col items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5"
  >
    <div
      className="h-[70px] w-[70px] overflow-hidden rounded-full transition-shadow duration-300 group-hover:shadow-[0_8px_24px_rgba(232,71,26,0.35)]"
      style={{ boxShadow: "0 4px 14px rgba(0,0,0,0.10)" }}
    >
      <img
        src={category.image ? resolveMediaUrl(category.image) : CATEGORY_PLACEHOLDER}
        alt={interactive ? category.name : ""}
        loading="eager"
        decoding="async"
        draggable={false}
        className="h-full w-full rounded-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.12]"
      />
    </div>
    <div className="text-center text-[11px] font-medium text-gray-600 transition-colors duration-200 group-hover:text-[#E8471A]">
      {category.name}
    </div>
  </button>
);

/**
 * Seamless horizontal marquee: pads categories until one loop unit fills the
 * viewport, then duplicates that unit in two equal flex groups so translateX(-50%)
 * loops without gaps or jumps (avoids the odd flex-gap halfway bug).
 */
const CategoryMarquee = ({ categories, onCategoryClick }: CategoryMarqueeProps) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [repeatsPerHalf, setRepeatsPerHalf] = useState(() => {
    if (typeof window === "undefined" || categories.length === 0) return 6;
    // Estimate before first layout so the track fills the screen on first paint.
    const approxSetWidth = categories.length * 104;
    return Math.max(2, Math.ceil((window.innerWidth * 1.25) / Math.max(approxSetWidth, 1)));
  });

  const remeasure = useCallback(() => {
    const viewport = viewportRef.current;
    const measure = measureRef.current;
    if (!viewport || !measure || categories.length === 0) return;

    // Include trailing gap (pr-6) so math matches the real set width.
    const setWidth = measure.scrollWidth + 24;
    const viewportWidth = viewport.clientWidth;
    if (setWidth <= 0 || viewportWidth <= 0) return;

    const next = Math.max(2, Math.ceil((viewportWidth * 1.25) / setWidth));
    setRepeatsPerHalf((prev) => (prev === next ? prev : next));
  }, [categories.length]);

  useLayoutEffect(() => {
    remeasure();
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => remeasure());
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [remeasure]);

  const half = useMemo(() => {
    if (!categories.length) return [];
    return Array.from({ length: repeatsPerHalf }, () => categories).flat();
  }, [categories, repeatsPerHalf]);

  const durationSec = useMemo(() => {
    const itemCount = half.length || 1;
    const approxHalfWidth = itemCount * 104;
    return Math.max(18, Math.round(approxHalfWidth / 80));
  }, [half.length]);

  if (!categories.length) return null;

  const renderSet = (items: MarqueeCategory[], keyPrefix: string, interactive: boolean) => (
    <div className="flex shrink-0 gap-6 pr-6">
      {items.map((category, index) => (
        <CategoryChip
          key={`${keyPrefix}-${category.id}-${index}`}
          category={category}
          interactive={interactive}
          onClick={interactive ? () => onCategoryClick(category.name) : undefined}
        />
      ))}
    </div>
  );

  return (
    <div
      ref={viewportRef}
      className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_6%,black_94%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_6%,black_94%,transparent_100%)]"
    >
      {/* Measure one base set (categories + inter-item gaps); trailing +24 matches pr-6. */}
      <div
        ref={measureRef}
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 -z-10 flex gap-6 opacity-0"
        style={{ visibility: "hidden" }}
      >
        {categories.map((category) => (
          <div key={`measure-${category.id}`} className="w-20 shrink-0" />
        ))}
      </div>

      <div
        className="category-marquee-track flex w-max"
        style={{ animationDuration: `${durationSec}s` }}
      >
        {renderSet(half, "a", true)}
        {renderSet(half, "b", false)}
      </div>

      <style>{`
        @keyframes category-marquee-scroll {
          from { transform: translate3d(0, 0, 0); }
          to { transform: translate3d(-50%, 0, 0); }
        }

        .category-marquee-track {
          animation-name: category-marquee-scroll;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform;
          backface-visibility: hidden;
        }

        .category-marquee-track:hover {
          animation-play-state: paused;
        }

        @media (prefers-reduced-motion: reduce) {
          .category-marquee-track {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

export default CategoryMarquee;
