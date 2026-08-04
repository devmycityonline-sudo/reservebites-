import { useRef } from "react";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { getCategoryFallbackImage } from "@/lib/restaurantImage";
import { useMagneticScrollSnap } from "@/hooks/useMagneticScrollSnap";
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

/**
 * Category strip — rotate+bounce icon hover, magnetic snap settle.
 */
const CategoryMarquee = ({ categories, onCategoryClick }: CategoryMarqueeProps) => {
  const railRef = useRef<HTMLDivElement>(null);
  useMagneticScrollSnap(railRef, [categories.length]);

  if (!categories.length) return null;

  return (
    <div
      className={cn(
        "relative",
        "[mask-image:linear-gradient(to_right,transparent_0%,black_4%,black_94%,transparent_100%)]",
        "[-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_4%,black_94%,transparent_100%)]",
      )}
    >
      <div
        ref={railRef}
        className={cn(
          "overflow-x-auto overflow-y-hidden px-1 pb-1",
          "snap-x snap-proximity scroll-smooth scrollbar-hide",
          "[-webkit-overflow-scrolling:touch]",
        )}
        role="list"
        aria-label="Food categories"
      >
        <div className="flex w-max gap-rb-4 pr-rb-6">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              role="listitem"
              data-magnetic
              onClick={() => onCategoryClick(category.name)}
              className={cn(
                "group/chip flex w-[5.5rem] shrink-0 snap-center flex-col items-center gap-rb-2",
                "rb-focus-ring rounded-2xl",
                "home-ease transition-[color] duration-200",
                "motion-safe:active:opacity-90",
              )}
            >
              <div
                className={cn(
                  "home-chip-bounce h-[72px] w-[72px] overflow-hidden rounded-full bg-brand-soft",
                  "shadow-md ring-1 ring-black/5",
                )}
              >
                <img
                  src={categoryImageSrc(category)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full rounded-full object-cover"
                  onError={(e) => {
                    const el = e.currentTarget;
                    const fallback = getCategoryFallbackImage(category.name);
                    if (el.src !== fallback) el.src = fallback;
                  }}
                />
              </div>
              <span className="line-clamp-2 text-center text-[11px] font-medium leading-tight text-gray-700 transition-colors duration-200 group-hover/chip:text-brand-deep">
                {category.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CategoryMarquee;
