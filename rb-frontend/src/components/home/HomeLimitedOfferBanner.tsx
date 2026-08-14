import { ArrowRight, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import biryaniArt from "@/assets/offer-biryani.png";
import { cn } from "@/lib/utils";
import type { MarketplaceOffer } from "@/types/offer";

type HomeLimitedOfferBannerProps = {
  offer: MarketplaceOffer;
  onClick: (offer: MarketplaceOffer) => void;
};

const HomeLimitedOfferBanner = ({ offer, onClick }: HomeLimitedOfferBannerProps) => {
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      className="mt-rb-6 px-rb-4 md:px-6 lg:px-8 xl:px-10"
      aria-labelledby="limited-offer-heading"
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <button
        type="button"
        onClick={() => onClick(offer)}
        className={cn(
          "group relative flex w-full items-stretch overflow-hidden rounded-[1.4rem] text-left",
          "bg-gradient-to-r from-[#FFE0C2] via-[#FFEBD4] to-[#FFF3E4]",
          "shadow-[0_14px_32px_rgba(255,109,0,0.14)]",
          "rb-focus-ring",
          "transition-transform duration-300 motion-safe:hover:-translate-y-1",
        )}
      >
        <div className="pointer-events-none absolute -left-8 top-0 h-28 w-28 rounded-full bg-brand-orange/10" />
        <div className="pointer-events-none absolute bottom-0 left-24 h-16 w-16 rounded-full bg-white/40" />

        <div className="relative z-10 min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-5">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-deep sm:text-[11px]">
            <Sparkles className="h-3 w-3 text-brand-orange" aria-hidden />
            Limited Time Offer
          </span>
          <h2
            id="limited-offer-heading"
            className="mt-1.5 font-heading text-lg font-extrabold leading-tight text-gray-900 sm:text-2xl"
          >
            {offer.discountLabel || offer.title}
          </h2>
          <p className="mt-1 truncate text-xs text-gray-600 sm:text-sm">
            {offer.title}
            {offer.restaurantName ? ` · ${offer.restaurantName}` : ""}
          </p>
          {offer.code ? (
            <span className="mt-3 inline-flex items-center rounded-lg border border-dashed border-brand-orange/55 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-brand-deep sm:text-xs">
              Use code: {offer.code}
            </span>
          ) : null}
        </div>

        <div className="relative w-[42%] shrink-0 sm:w-48 md:w-56">
          <img
            src={biryaniArt}
            alt=""
            className="h-full min-h-[8.75rem] w-full object-cover object-center transition-transform duration-500 motion-safe:group-hover:scale-105"
          />
          <span className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-orange shadow-md transition-transform duration-300 motion-safe:group-hover:translate-x-0.5 sm:h-10 sm:w-10">
            <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        </div>
      </button>
    </motion.section>
  );
};

export default HomeLimitedOfferBanner;
