import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

import { CravingHeadline } from "@/components/home/CravingHeadline";
import heroBanner from "@/assets/hero-banner-foods.png";
import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";

const PlatformHeroCarousel = () => {
  const { requestNavigateToMode } = useModeSwitchGuard();
  const reduceMotion = useReducedMotion();

  return (
    <section
      className="relative mx-4 mt-3 overflow-hidden rounded-[1.25rem] shadow-[0_10px_28px_rgba(15,23,42,0.14)] sm:rounded-[1.5rem] md:mx-6 md:mt-4 lg:mx-8 xl:mx-10"
      aria-label="Welcome"
    >
      <div className="relative h-[176px] sm:h-[196px] md:h-[220px]">
        <img
          src={heroBanner}
          alt="Favorite foods"
          className="home-hero-kenburns absolute inset-0 h-full w-full object-cover object-[82%_center]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />

        <motion.div
          className="relative z-10 flex h-full max-w-[74%] flex-col justify-center px-4 sm:max-w-[56%] sm:px-6 md:px-8"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <CravingHeadline className="font-heading text-lg font-bold leading-[1.15] tracking-tight text-white sm:text-2xl md:text-[1.75rem]" />
          <p className="mt-1 max-w-md text-[11px] leading-snug text-white/80 sm:mt-1.5 sm:text-sm">
            Order from the best restaurants near you — delivery, dine-out, takeaway &amp; more.
          </p>
          <button
            type="button"
            onClick={() => requestNavigateToMode(ORDER_MODE_HUB_PATHS.delivery)}
            className="home-cta rb-focus-ring mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-brand-orange py-1.5 pl-3.5 pr-1 text-xs font-bold text-white sm:mt-3 sm:text-sm"
          >
            Order Now
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-orange sm:h-7 sm:w-7">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </button>
        </motion.div>
      </div>
    </section>
  );
};

export default PlatformHeroCarousel;

