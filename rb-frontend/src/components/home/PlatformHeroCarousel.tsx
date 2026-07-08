import { useEffect, useState } from "react";
import heroImage from "@/assets/hero-food.jpg";
import {
  getMarketingSessionId,
  hasRecordedImpression,
  markImpressionRecorded,
} from "@/lib/marketingSession";
import { platformApi, type MarketingExperimentAssignment, type PlatformBannerPublic } from "@/services/platformService";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const ROTATE_MS = 4000;

const PlatformHeroCarousel = () => {
  const [banners, setBanners] = useState<PlatformBannerPublic[]>([]);
  const [experimentAssignment, setExperimentAssignment] = useState<MarketingExperimentAssignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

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
    if (experimentVariant || banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [banners.length, experimentVariant]);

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
    return (
      <section className="relative mt-0 h-72 w-full overflow-hidden bg-muted animate-pulse md:h-[480px] lg:h-[520px]" />
    );
  }

  if (experimentVariant) {
    const content = (
      <>
        <img
          src={experimentVariant.image ? resolveMediaUrl(experimentVariant.image) : heroImage}
          alt={experimentVariant.title}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background: "linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.2) 50%, transparent 100%)",
          }}
        />
        <div className="relative z-10 h-full flex flex-col justify-end p-6 md:p-10">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/80">
            {experimentAssignment?.experiment?.name} • Variant {experimentVariant.label}
          </p>
          <h2 className="text-2xl md:text-4xl font-heading font-bold text-white">{experimentVariant.title}</h2>
        </div>
      </>
    );

    if (experimentVariant.link_url) {
      return (
        <a
          href={experimentVariant.link_url}
          className="relative mt-0 block h-72 w-full overflow-hidden md:h-[480px] lg:h-[520px]"
          onClick={trackExperimentClick}
        >
          {content}
        </a>
      );
    }

    return (
      <section className="relative mt-0 h-72 w-full overflow-hidden md:h-[480px] lg:h-[520px]">
        {content}
      </section>
    );
  }

  if (!banners.length) {
    return (
      <section className="relative mt-0 h-72 w-full overflow-hidden md:h-[480px] lg:h-[520px]">
        <img
          src={heroImage}
          alt="Delicious food spread"
          className="absolute inset-0 w-full h-full object-cover"
          width={1920}
          height={800}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to right, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)",
          }}
        />
        <div className="relative z-10 h-full flex flex-col justify-end p-6 md:p-10">
          <h1 className="text-3xl md:text-5xl font-heading font-bold text-primary-foreground mb-2">
            Craving something <span className="text-gradient">delicious?</span>
          </h1>
          <p className="text-primary-foreground/80 text-sm md:text-base max-w-sm md:max-w-lg">
            Order from the best restaurants near you — delivery, dine-out, takeaway & more.
          </p>
        </div>
      </section>
    );
  }

  const active = banners[activeIndex];

  const content = (
    <>
      <img
        src={active.image ? resolveMediaUrl(active.image) : heroImage}
        alt={active.title}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.2) 50%, transparent 100%)",
        }}
      />
      <div className="relative z-10 h-full flex flex-col justify-end p-6 md:p-10">
        <h2 className="text-2xl md:text-4xl font-heading font-bold text-white">{active.title}</h2>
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
                "h-2 rounded-full transition-all",
                index === activeIndex ? "w-6 bg-white" : "w-2 bg-white/50",
              )}
            />
          ))}
        </div>
      ) : null}
    </>
  );

  if (active.link_url) {
    return (
      <a
        href={active.link_url}
        className="relative mt-0 block h-72 w-full overflow-hidden md:h-[480px] lg:h-[520px]"
      >
        {content}
      </a>
    );
  }

  return (
    <section className="relative mt-0 h-72 w-full overflow-hidden md:h-[480px] lg:h-[520px]">
      {content}
    </section>
  );
};

export default PlatformHeroCarousel;
