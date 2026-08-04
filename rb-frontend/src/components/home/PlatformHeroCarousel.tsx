import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import heroImage from "@/assets/hero-food.jpg";
import { CravingHeadline } from "@/components/home/CravingHeadline";
import { useModeSwitchGuard } from "@/hooks/useModeSwitchGuard";
import {
  getMarketingSessionId,
  hasRecordedImpression,
  markImpressionRecorded,
} from "@/lib/marketingSession";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { platformApi, type MarketingExperimentAssignment, type PlatformBannerPublic } from "@/services/platformService";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const ROTATE_MS = 4000;

const bannerFrame =
  "relative mx-4 mt-3 h-[168px] overflow-hidden rounded-2xl sm:h-[184px] md:mx-6 md:mt-4 md:h-[210px] md:rounded-[1.25rem] lg:mx-8 lg:h-[228px] xl:mx-10 xl:h-[248px]";

const bannerContent =
  "relative z-10 flex h-full flex-col justify-center px-4 py-3.5 sm:px-5 md:px-8 md:py-4";

const heroOverlay =
  "linear-gradient(105deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.48) 40%, rgba(0,0,0,0.14) 70%, transparent 100%)";

function isInternalAppPath(url: string): boolean {
  if (!url) return false;
  if (url.startsWith("/")) return true;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

function toAppPath(url: string): string {
  if (url.startsWith("/")) return url;
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || ORDER_MODE_HUB_PATHS.delivery;
  } catch {
    return ORDER_MODE_HUB_PATHS.delivery;
  }
}

function HeroTextEntrance({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.08 } },
      }}
    >
      {children}
    </motion.div>
  );
}

const textItem = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
  },
};

const ctaClass =
  "home-cta rb-focus-ring mt-2.5 inline-flex w-fit items-center justify-center rounded-full bg-brand-orange px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-black/25 hover:bg-brand-deep sm:mt-3 sm:px-5 sm:py-2 sm:text-sm";

const PlatformHeroCarousel = () => {
  const navigate = useNavigate();
  const { requestNavigateToMode } = useModeSwitchGuard();
  const [banners, setBanners] = useState<PlatformBannerPublic[]>([]);
  const [experimentAssignment, setExperimentAssignment] = useState<MarketingExperimentAssignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const sessionId = getMarketingSessionId();
    Promise.all([
      platformApi.bannerExperiment(sessionId).then((res) => res.data),
      platformApi.banners().then((res) => res.data.results ?? []),
    ])
      .then(([assignment, bannerRows]) => {
        setExperimentAssignment(assignment);
        setBanners(bannerRows);
      })
      .catch(() => {
        setExperimentAssignment(null);
        setBanners([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const experimentVariant = experimentAssignment?.experiment
    ? experimentAssignment.variant
    : null;

  useEffect(() => {
    if (!experimentVariant || !experimentAssignment?.experiment) return;
    if (hasRecordedImpression(experimentAssignment.experiment.id, experimentVariant.id)) return;

    markImpressionRecorded(experimentAssignment.experiment.id, experimentVariant.id);
    const sessionId = getMarketingSessionId();
    void platformApi.trackBannerEvent({
      session_id: sessionId,
      experiment_id: experimentAssignment.experiment.id,
      variant_id: experimentVariant.id,
      event_type: "impression",
    });
  }, [experimentAssignment, experimentVariant]);

  useEffect(() => {
    if (experimentVariant || banners.length <= 1 || reduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [banners.length, experimentVariant, reduceMotion]);

  const trackExperimentClick = () => {
    if (!experimentVariant || !experimentAssignment?.experiment) return;
    const sessionId = getMarketingSessionId();
    void platformApi.trackBannerEvent({
      session_id: sessionId,
      experiment_id: experimentAssignment.experiment.id,
      variant_id: experimentVariant.id,
      event_type: "click",
    });
  };

  const handleCta = (linkUrl?: string | null) => {
    const url = (linkUrl || "").trim();
    if (!url) {
      requestNavigateToMode(ORDER_MODE_HUB_PATHS.delivery);
      return;
    }
    if (isInternalAppPath(url)) {
      const path = toAppPath(url);
      // Mode hubs go through cart guard; other internal paths navigate directly.
      if (
        path.startsWith(ORDER_MODE_HUB_PATHS.delivery) ||
        path.startsWith(ORDER_MODE_HUB_PATHS.takeaway) ||
        path.startsWith(ORDER_MODE_HUB_PATHS.dine_in) ||
        path.startsWith(ORDER_MODE_HUB_PATHS.drive_through)
      ) {
        requestNavigateToMode(path);
      } else {
        navigate(path);
      }
      return;
    }
    window.location.assign(url);
  };

  if (loading) {
    return (
      <section
        className={cn(bannerFrame, "animate-pulse bg-muted")}
        aria-label="Promotional banners"
        aria-busy="true"
      />
    );
  }

  if (experimentVariant) {
    return (
      <section className={bannerFrame} aria-label="Promotional banner">
        <img
          src={experimentVariant.image ? resolveMediaUrl(experimentVariant.image) : heroImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0" style={{ background: heroOverlay }} />
        <div className={bannerContent}>
          <HeroTextEntrance>
            <motion.h2 variants={textItem} className="font-heading text-xl font-bold text-white sm:text-2xl md:text-3xl">
              {experimentVariant.title}
            </motion.h2>
            <motion.div variants={textItem}>
              <button
                type="button"
                className={ctaClass}
                onClick={() => {
                  trackExperimentClick();
                  handleCta(experimentVariant.link_url);
                }}
              >
                {experimentVariant.link_url ? "Explore offer" : "Order now"}
              </button>
            </motion.div>
          </HeroTextEntrance>
        </div>
      </section>
    );
  }

  if (!banners.length) {
    return (
      <section className={bannerFrame} aria-label="Welcome">
        <img
          src={heroImage}
          alt="Delicious food spread"
          className="absolute inset-0 h-full w-full object-cover object-center"
          width={1920}
          height={800}
        />
        <div className="absolute inset-0" style={{ background: heroOverlay }} />
        <div className={bannerContent}>
          <HeroTextEntrance>
            <motion.div variants={textItem}>
              <CravingHeadline className="mb-1 font-heading text-lg font-bold leading-tight text-primary-foreground sm:text-xl md:mb-1.5 md:text-2xl lg:text-[1.75rem]" />
            </motion.div>
            <motion.p
              variants={textItem}
              className="max-w-sm text-[11px] leading-snug text-primary-foreground/85 sm:max-w-md sm:text-xs md:text-sm"
            >
              Order from the best restaurants near you — delivery, dine-out, takeaway & more.
            </motion.p>
            <motion.div variants={textItem}>
              <button
                type="button"
                className={ctaClass}
                onClick={() => requestNavigateToMode(ORDER_MODE_HUB_PATHS.delivery)}
              >
                Order now
              </button>
            </motion.div>
          </HeroTextEntrance>
        </div>
      </section>
    );
  }

  const active = banners[activeIndex];

  const dots =
    banners.length > 1 ? (
      <div
        className="absolute bottom-2.5 left-0 right-0 z-20 flex justify-center gap-1.5"
        role="tablist"
        aria-label="Banner slides"
      >
        {banners.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            aria-label={`Go to banner ${index + 1}`}
            onClick={() => setActiveIndex(index)}
            className={cn(
              "h-1.5 rounded-full transition-all duration-200 rb-focus-ring",
              index === activeIndex ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/75",
            )}
          />
        ))}
      </div>
    ) : null;

  return (
    <section className={bannerFrame} aria-roledescription="carousel" aria-label="Promotional banners">
      <AnimatePresence mode="wait" initial={false}>
        <motion.img
          key={active.id}
          src={active.image ? resolveMediaUrl(active.image) : heroImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.35 }}
        />
      </AnimatePresence>
      <div className="absolute inset-0" style={{ background: heroOverlay }} />
      <div className={bannerContent}>
        <HeroTextEntrance>
          <motion.h2 variants={textItem} className="font-heading text-xl font-bold text-white sm:text-2xl md:text-3xl">
            {active.title}
          </motion.h2>
          <motion.div variants={textItem}>
            <button
              type="button"
              className={ctaClass}
              onClick={() => handleCta(active.link_url)}
            >
              {active.link_url ? "Explore offer" : "Order now"}
            </button>
          </motion.div>
        </HeroTextEntrance>
      </div>
      {dots}
    </section>
  );
};

export default PlatformHeroCarousel;
