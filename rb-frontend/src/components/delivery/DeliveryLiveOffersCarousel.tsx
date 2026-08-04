import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import type { MarketplaceOffer } from "@/types/offer";

const GAP_PX = 14;
const ARROW_PX = 36;
const CARD_WIDTH_PX = 184; // ~11.5rem

type DeliveryLiveOffersCarouselProps = {
  offers: MarketplaceOffer[];
  onOfferClick: (offer: MarketplaceOffer) => void;
};

export function DeliveryLiveOffersCarousel({ offers, onOfferClick }: DeliveryLiveOffersCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const page = Math.max(CARD_WIDTH_PX + GAP_PX, Math.floor(el.clientWidth * 0.85));
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const next = Math.min(max, Math.max(0, el.scrollLeft + direction * page));
    el.scrollTo({ left: next, behavior: "smooth" });
  };

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => updateScrollButtons();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => updateScrollButtons());
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [offers.length, updateScrollButtons]);

  if (offers.length === 0) return null;

  return (
    <div className="flex w-full items-center gap-1.5">
      <div className="flex shrink-0 items-center justify-center" style={{ width: ARROW_PX }}>
        <button
          type="button"
          aria-label="Previous live offers"
          tabIndex={canScrollLeft ? 0 : -1}
          onClick={() => scrollByPage(-1)}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50",
            !canScrollLeft && "pointer-events-none invisible",
          )}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>

      <div className="min-w-0 flex-1 overflow-hidden">
        <div
          ref={scrollRef}
          className="w-full overflow-x-auto overflow-y-hidden scrollbar-hide [-webkit-overflow-scrolling:touch]"
        >
          <div className="flex w-max gap-3.5 pb-1">
            {offers.map((deal) => (
              <button
                key={deal.id}
                type="button"
                onClick={() => onOfferClick(deal)}
                className={cn(
                  "group relative w-[11.5rem] shrink-0 overflow-hidden rounded-[1.35rem] text-left",
                  "bg-white shadow-[0_10px_28px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]",
                  "transition-[transform,box-shadow] duration-200",
                  "motion-safe:hover:-translate-y-1.5 hover:shadow-[0_16px_36px_rgba(255,109,0,0.18)]",
                  "rb-focus-ring",
                )}
              >
                <div className="relative h-[7.25rem] overflow-hidden">
                  <img
                    src={resolveMediaUrl(deal.imageUrl) || getRestaurantCoverImage(null)}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-110"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = getRestaurantCoverImage(null);
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <span className="absolute left-2.5 top-2.5 max-w-[85%] truncate rounded-lg bg-gradient-to-r from-brand-orange to-brand-deep px-2 py-1 text-[11px] font-extrabold text-white shadow-md">
                    {deal.discountLabel}
                  </span>
                  <p className="absolute inset-x-2.5 bottom-2 truncate text-[11px] font-semibold text-white/95 drop-shadow">
                    {deal.title}
                  </p>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-deep">
                    {deal.restaurantName.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{deal.restaurantName}</p>
                    <p className="text-[10px] font-medium text-brand-deep">View offer →</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-center" style={{ width: ARROW_PX }}>
        <button
          type="button"
          aria-label="Next live offers"
          tabIndex={canScrollRight ? 0 : -1}
          onClick={() => scrollByPage(1)}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50",
            !canScrollRight && "pointer-events-none invisible",
          )}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
