import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import heroImage from "@/assets/hero-food.jpg";
import { CravingHeadline } from "@/components/home/CravingHeadline";
import {
  getMarketingSessionId,
  hasRecordedImpression,
  markImpressionRecorded,
} from "@/lib/marketingSession";
import { platformApi, type MarketingExperimentAssignment, type PlatformBannerPublic } from "@/services/platformService";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const ROTATE_MS = 4000;

/** Compact hero — short enough to feel premium next to service cards. */
const bannerFrame =
  "relative mx-4 mt-3 h-[180px] overflow-hidden rounded-2xl sm:h-[200px] md:mx-6 md:mt-4 md:h-[260px] md:rounded-3xl lg:mx-8 lg:h-[280px] xl:mx-10";

const bannerContent =
  "relative z-10 flex h-full flex-col justify-center px-5 py-5 sm:px-6 md:px-10 md:py-6";

const heroOverlay =
  "linear-gradient(105deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.42) 42%, rgba(0,0,0,0.12) 72%, transparent 100%)";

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
        show: { transition: { staggerChildren: 0.1 } },
      }}
    >
      {children}
    </motion.div>
  );
}

const textItem = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
  },
};

const PlatformHeroCarousel = () => {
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

  if (loading) {
    return <section className={cn(bannerFrame, "animate-pulse bg-muted")} />;
  }

  if (experimentVariant) {
    const content = (
      <>
        <img
          src={experimentVariant.image ? resolveMediaUrl(experimentVariant.image) : heroImage}
          alt={experimentVariant.title}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0" style={{ background: heroOverlay }} />
        <div className={bannerContent}>
          <HeroTextEntrance>
            <motion.p
              variants={textItem}
              className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/80"
            >
              {experimentAssignment?.experiment?.name} • Variant {experimentVariant.label}
            </motion.p>
            <motion.h2 variants={textItem} className="font-heading text-2xl font-bold text-white md:text-4xl">
              {experimentVariant.title}
            </motion.h2>
          </HeroTextEntrance>
        </div>
      </>
    );

    if (experimentVariant.link_url) {
      return (
        <a href={experimentVariant.link_url} className={cn(bannerFrame, "block")} onClick={trackExperimentClick}>
          {content}
        </a>
      );
    }

    return <section className={bannerFrame}>{content}</section>;
  }

  if (!banners.length) {
    return (
      <section className={bannerFrame}>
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
              <CravingHeadline className="mb-1.5 font-heading text-xl font-bold leading-tight text-primary-foreground sm:text-2xl md:mb-2 md:text-3xl lg:text-4xl" />
            </motion.div>
            <motion.p
              variants={textItem}
              className="max-w-md text-xs leading-relaxed text-primary-foreground/85 sm:text-sm md:max-w-lg md:text-base"
            >
              Order from the best restaurants near you — delivery, dine-out, takeaway & more.
            </motion.p>
          </HeroTextEntrance>
        </div>
      </section>
    );
  }

  const active = banners[activeIndex];

  const content = (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.img
          key={active.id}
          src={active.image ? resolveMediaUrl(active.image) : heroImage}
          alt={active.title}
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
          <motion.h2 variants={textItem} className="font-heading text-2xl font-bold text-white md:text-4xl">
            {active.title}
          </motion.h2>
        </HeroTextEntrance>
      </div>
      {banners.length > 1 ? (
        <div className="absolute bottom-4 left-0 right-0 z-20 flex justify-center gap-2">
          {banners.map((banner, index) => (
            <button
              key={banner.id}
              type="button"
              aria-label={`Go to banner ${index + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(index);
              }}
              className={cn(
                "h-2 rounded-full transition-all duration-200",
                index === activeIndex ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/75",
              )}
            />
          ))}
        </div>
      ) : null}
    </>
  );

  if (active.link_url) {
    return (
      <a href={active.link_url} className={cn(bannerFrame, "block")}>
        {content}
      </a>
    );
  }

  return <section className={bannerFrame}>{content}</section>;
};

export default PlatformHeroCarousel;
