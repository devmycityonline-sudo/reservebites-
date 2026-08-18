import { useMemo } from "react";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { getCategoryFallbackImage } from "@/lib/restaurantImage";
import { cn } from "@/lib/utils";
import type { MarqueeCategory } from "@/services/customerApi";

type CategoryMarqueeProps = {
  categories: MarqueeCategory[];
  onCategoryClick: (categoryName: string) => void;
};

function categoryImageSrc(category: MarqueeCategory): string {
  if (category.image?.trim()) {
    return resolveMediaUrl(category.image);
  }
  return getCategoryFallbackImage(category.name);
}

type ChipProps = {
  category: MarqueeCategory;
  onCategoryClick: (categoryName: string) => void;
};

function CategoryChip({ category, onCategoryClick }: Omit<ChipProps, "chipKey">) {
  return (
    <button
      type="button"
      role="listitem"
      onClick={() => onCategoryClick(category.name)}
      className={cn(
        "group/chip flex w-[3.5rem] shrink-0 flex-col items-center gap-1 sm:w-[5.25rem] sm:gap-rb-2 md:w-[6.25rem]",
        "rb-focus-ring rounded-2xl",
        "home-ease transition-[color] duration-200",
        "motion-safe:active:opacity-90",
      )}
    >
      <div
        className={cn(
          "home-chip-bounce h-11 w-11 overflow-hidden rounded-full bg-white sm:h-[68px] sm:w-[68px] md:h-[76px] md:w-[76px]",
          "shadow-[0_10px_24px_rgba(255,109,0,0.12)] ring-2 ring-white",
          "transition-transform duration-300 motion-safe:group-hover/chip:scale-110 motion-safe:group-hover/chip:shadow-[0_14px_28px_rgba(255,109,0,0.22)]",
        )}
      >
        <img
          src={categoryImageSrc(category)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full rounded-full object-cover transition-transform duration-500 motion-safe:group-hover/chip:scale-110"
          onError={(e) => {
            const el = e.currentTarget;
            const fallback = getCategoryFallbackImage(category.name);
            if (el.src !== fallback) el.src = fallback;
          }}
        />
      </div>
      <span className="line-clamp-2 text-center text-[10px] font-semibold leading-tight text-gray-800 transition-colors duration-200 group-hover/chip:text-brand-orange sm:text-xs">
        {category.name}
      </span>
    </button>
  );
}

/**
 * Auto-scrolling category marquee. Duplicates items so even a short list can loop.
 * Pauses on hover; respects prefers-reduced-motion (static strip).
 */
const CategoryMarquee = ({ categories, onCategoryClick }: CategoryMarqueeProps) => {
  const loopTrack = useMemo(() => {
    if (!categories.length) return [] as MarqueeCategory[];
    // Enough chips so the strip fills a wide desktop and can scroll smoothly.
    const minSlots = 12;
    const repeats = Math.max(2, Math.ceil(minSlots / categories.length));
    return Array.from({ length: repeats }, () => categories).flat();
  }, [categories]);

  if (!categories.length) return null;

  // Two identical tracks for a seamless CSS loop (translate -50%).
  const tracks = [0, 1] as const;

  return (
    <div
      className={cn(
        "group/marquee relative overflow-hidden py-rb-1",
        "[mask-image:linear-gradient(to_right,transparent_0%,black_4%,black_94%,transparent_100%)]",
        "[-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_4%,black_94%,transparent_100%)]",
      )}
      role="list"
      aria-label="Food categories"
    >
      <div
        className={cn(
          "flex w-max gap-2.5 sm:gap-rb-4",
          "home-category-marquee",
          "motion-reduce:animate-none",
        )}
      >
        {tracks.map((copy) => (
          <div key={copy} className="flex shrink-0 gap-2.5 pr-2.5 sm:gap-rb-4 sm:pr-rb-4" aria-hidden={copy === 1}>
            {loopTrack.map((category, index) => (
              <CategoryChip
                key={`${copy}-${category.id}-${index}`}
                category={category}
                onCategoryClick={onCategoryClick}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default CategoryMarquee;
