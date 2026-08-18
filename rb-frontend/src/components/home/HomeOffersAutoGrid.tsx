import { useEffect, useRef, useState } from "react";
import { ArrowRight, Percent, Sparkles } from "lucide-react";
import { useReducedMotion } from "framer-motion";

import { resolveMediaUrl } from "@/lib/mediaUrl";
import { RESTAURANT_IMAGE_FALLBACK } from "@/lib/restaurantImage";
import { cn } from "@/lib/utils";
import type { MarketplaceOffer } from "@/types/offer";

type HomeOffersAutoGridProps = {
  offers: MarketplaceOffer[];
  onOfferClick: (deal: MarketplaceOffer) => void;
};

const ROTATE_MS = 4500;

function offerFoodSrc(deal: MarketplaceOffer): string {
  return resolveMediaUrl(deal.imageUrl) || RESTAURANT_IMAGE_FALLBACK;
}

function OfferBannerDecor() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="home-offer-banner-grain absolute inset-0" />
      <div className="absolute -left-16 -top-24 h-48 w-64 rounded-[100%] bg-[#f0c48a]/55" />
      <div className="absolute bottom-[-28%] left-[12%] h-36 w-52 rounded-[100%] bg-[#e8b56a]/28" />
      <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#f6d7a8]/40" />
      <div className="absolute bottom-6 right-[38%] h-14 w-14 rounded-full bg-white/30" />

      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 220" fill="none" preserveAspectRatio="xMidYMid slice">
        <g fill="#8a5a28" opacity="0.28">
          {Array.from({ length: 4 }).map((_, row) =>
            Array.from({ length: 5 }).map((__, col) => (
              <circle key={`${row}-${col}`} cx={168 + col * 9} cy={42 + row * 9} r="1.15" />
            )),
          )}
        </g>
        <g fill="#8a5a28" opacity="0.22">
          {Array.from({ length: 3 }).map((_, row) =>
            Array.from({ length: 4 }).map((__, col) => (
              <circle key={`${row}-${col}`} cx={52 + col * 8} cy={58 + row * 8} r="1.05" />
            )),
          )}
        </g>
        <path d="M96 52l2.2 5.4 5.6.2-4.4 3.6 1.5 5.4L96 63.8l-4.9 2.8 1.5-5.4-4.4-3.6 5.6-.2Z" fill="#c45a12" opacity="0.55" />
        <path d="M246 34l1.7 4.2 4.4.1-3.4 2.8 1.2 4.2-3.9-2.2-3.9 2.2 1.2-4.2-3.4-2.8 4.4-.1Z" fill="#c45a12" opacity="0.4" />
        <path d="M28 92l1.4 3.4 3.5.1-2.8 2.2.9 3.4-3-1.8-3 1.8.9-3.4-2.8-2.2 3.5-.1Z" fill="#c45a12" opacity="0.45" />
      </svg>
    </div>
  );
}

function OfferBanner({
  deal,
  onOfferClick,
}: {
  deal: MarketplaceOffer;
  onOfferClick: (deal: MarketplaceOffer) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOfferClick(deal)}
      className={cn(
        "home-shine home-offer-banner-art group relative flex aspect-[16/9] w-full items-center overflow-hidden rounded-2xl text-left sm:aspect-[2/1] sm:rounded-[1.35rem] md:aspect-auto md:min-h-[16.5rem] lg:min-h-[18rem]",
        "shadow-[0_14px_36px_rgba(255,109,0,0.16)]",
        "transition-transform duration-300 motion-safe:hover:-translate-y-1",
        "rb-focus-ring",
      )}
    >
      <OfferBannerDecor />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-center py-3 pl-3 pr-[40%] sm:py-5 sm:pl-5 sm:pr-[44%] md:py-6 md:pl-6">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <span className="relative flex h-8 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-orange text-white shadow-[0_8px_16px_rgba(234,88,12,0.35)] sm:h-10 sm:w-9 sm:rounded-xl">
            <span className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#fff4e8] ring-2 ring-brand-orange sm:h-2 sm:w-2" />
            <Percent className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.75} aria-hidden />
          </span>
          <span className="inline-flex items-center gap-1 text-[8px] font-extrabold uppercase tracking-[0.14em] text-brand-deep sm:text-[10px]">
            <Sparkles className="h-3 w-3 text-brand-orange" aria-hidden />
            Limited Time Offer
          </span>
        </div>

        <p className="mt-2 flex items-center gap-1.5 font-heading text-base font-extrabold leading-none tracking-tight text-gray-900 sm:mt-3 sm:gap-2.5 sm:text-2xl md:text-3xl">
          <span className="min-w-0 truncate">{deal.discountLabel || deal.title}</span>
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-orange text-white shadow-md transition-transform duration-300 motion-safe:group-hover:translate-x-0.5 sm:h-8 sm:w-8">
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />
          </span>
        </p>
        <p className="mt-1.5 line-clamp-1 text-[10px] font-medium text-gray-700 sm:text-sm">
          {deal.restaurantName || deal.title}
        </p>
        {deal.code ? (
          <span className="mt-2.5 inline-flex w-fit max-w-full truncate rounded-lg border border-dashed border-brand-orange/60 bg-white/90 px-2 py-1 text-[9px] font-bold text-brand-deep shadow-sm sm:text-xs">
            Use code: {deal.code}
          </span>
        ) : null}
      </div>

      <div className="absolute inset-y-2.5 right-2.5 z-[1] w-[36%] overflow-hidden rounded-xl shadow-[0_12px_28px_rgba(120,53,15,0.22)] ring-2 ring-white/90 sm:inset-y-4 sm:right-4 sm:w-[38%] sm:rounded-[1.35rem] sm:ring-4">
        <img
          src={offerFoodSrc(deal)}
          alt=""
          className="h-full w-full object-cover object-center transition-transform duration-500 motion-safe:group-hover:scale-105"
          onError={(e) => {
            if (e.currentTarget.src !== RESTAURANT_IMAGE_FALLBACK) {
              e.currentTarget.src = RESTAURANT_IMAGE_FALLBACK;
            }
          }}
        />
      </div>
    </button>
  );
}

export default function HomeOffersAutoGrid({ offers, onOfferClick }: HomeOffersAutoGridProps) {
  const reduceMotion = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: 0 });
  }, [offers]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || reduceMotion || paused) return undefined;

    const timer = window.setInterval(() => {
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      if (max < 4) return;
      const pageWidth = el.clientWidth;
      const next = el.scrollLeft + pageWidth;
      el.scrollTo({
        left: next >= max - 4 ? 0 : next,
        behavior: "smooth",
      });
    }, ROTATE_MS);

    return () => window.clearInterval(timer);
  }, [offers.length, reduceMotion, paused]);

  if (!offers.length) return null;

  return (
    <div
      className="group/offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
    >
      <div
        ref={scrollerRef}
        className={cn(
          "flex gap-2.5 overflow-x-auto overflow-y-hidden pb-1 sm:gap-4",
          "snap-x snap-mandatory scroll-smooth scrollbar-hide",
          "[-webkit-overflow-scrolling:touch]",
        )}
        aria-label="Top offers"
      >
        {offers.map((deal) => (
          <div
            key={deal.id}
            className="min-w-full shrink-0 snap-start sm:min-w-0 sm:w-[calc(50%-0.5rem)]"
          >
            <OfferBanner deal={deal} onOfferClick={onOfferClick} />
          </div>
        ))}
      </div>
    </div>
  );
}
