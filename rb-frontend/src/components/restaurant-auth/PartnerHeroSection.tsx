import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type Variants,
} from 'framer-motion';
import {
  ArrowRight,
  ClipboardList,
  LayoutDashboard,
  Package,
  PlusCircle,
  Sparkles,
  Star,
  Store,
  User,
} from 'lucide-react';

import PartnerHeroShowcase from '@/components/restaurant-auth/PartnerHeroShowcase';
import { cn } from '@/lib/utils';
import { RESTAURANT_IMAGES } from '@/constants/restaurantImages';

const STATS = [
  { Icon: Store, end: 10000, suffix: '+', label: 'Restaurants' },
  { Icon: Package, end: 3, suffix: 'L+', label: 'Monthly Orders', decimals: 0 },
  { Icon: Star, end: 4.5, suffix: '', label: 'Partner Rating', decimals: 1 },
] as const;

const HEADLINE_LINE_1 = ['Grow', 'your', 'restaurant'];
const HEADLINE_LINE_2 = ['with', 'ReserveBites'];

const CTA_PRIMARY =
  'partner-cta-primary-idle partner-hero-cta-label-safe group inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary to-orange-500 px-8 py-4 text-base font-bold text-white shadow-lg shadow-primary/40 transition-[transform,box-shadow] duration-300 ease hover:scale-[1.04] hover:shadow-[0_0_32px_rgba(229,57,53,0.55)] sm:w-auto';

const CTA_SECONDARY =
  'partner-hero-cta-label-safe group inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-white/80 bg-white/10 px-8 py-4 text-base font-semibold text-white backdrop-blur-sm transition-[transform,box-shadow,border-color,background-color] duration-300 ease hover:scale-[1.03] hover:border-white hover:bg-white/20 hover:shadow-[0_0_24px_rgba(255,255,255,0.15)] sm:w-auto';

const CTA_OUTLINE =
  'partner-hero-cta-label-safe group inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-white/60 px-8 py-4 text-base font-semibold text-white transition-[transform,box-shadow,border-color,background-color] duration-300 ease hover:scale-[1.03] hover:border-white hover:bg-white/10 hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] sm:w-auto';

const CTA_DASHBOARD =
  'partner-hero-cta-label-safe group inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 px-8 py-4 text-base font-bold text-white shadow-lg shadow-emerald-500/30 transition-[transform,box-shadow] duration-300 ease hover:scale-[1.04] hover:shadow-[0_0_28px_rgba(16,185,129,0.45)] sm:w-auto';

const fadeUpBlur: Variants = {
  hidden: { opacity: 0, y: 24, filter: 'blur(8px)' },
  visible: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

function AnimatedCounter({
  end,
  suffix = '',
  decimals = 0,
  duration = 1500,
}: {
  end: number;
  suffix?: string;
  decimals?: number;
  duration?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [value, setValue] = useState(reducedMotion ? end : 0);

  useEffect(() => {
    if (reducedMotion) {
      setValue(end);
      return;
    }

    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const next = end * eased;
      setValue(decimals > 0 ? Math.round(next * 10) / 10 : Math.round(next));

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setValue(end);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [end, decimals, duration, reducedMotion]);

  const display =
    decimals > 0
      ? value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : value.toLocaleString();

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}

function FloatingParticles({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;

  const particles = Array.from({ length: 14 }, (_, i) => ({
    id: i,
    left: `${(i * 17 + 7) % 100}%`,
    top: `${(i * 23 + 11) % 100}%`,
    size: 4 + (i % 4) * 2,
    delay: i * 0.35,
    duration: 4 + (i % 5),
  }));

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-full bg-orange-300/30"
          style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
          animate={{ y: [0, -30, 0], opacity: [0.2, 0.7, 0.2] }}
          transition={{ duration: p.duration, repeat: Infinity, delay: p.delay, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

function StaggeredWord({
  word,
  index,
  className,
  isBrand = false,
  isAccent = false,
}: {
  word: string;
  index: number;
  className?: string;
  isBrand?: boolean;
  isAccent?: boolean;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.span
      initial={reducedMotion ? false : 'hidden'}
      animate="visible"
      variants={fadeUpBlur}
      transition={{
        delay: index * 0.09,
        duration: 0.55,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn(
        'inline-block',
        (isBrand || isAccent) && 'partner-hero-accent-text',
        isBrand && 'partner-hero-brand-animated',
        !isBrand && !isAccent && className,
      )}
    >
      {word}
    </motion.span>
  );
}

type PartnerHeroSectionProps = {
  isOwnerSession: boolean;
  hasApprovedRestaurant: boolean;
  hasDraft: boolean;
  hasApplication: boolean;
};

const PartnerHeroSection = ({
  isOwnerSession,
  hasApprovedRestaurant,
  hasDraft,
  hasApplication,
}: PartnerHeroSectionProps) => {
  const reducedMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement | null>(null);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  const { scrollY } = useScroll();
  const heroBgY = useTransform(scrollY, [0, 600], [0, 120]);
  const heroContentY = useTransform(scrollY, [0, 600], [0, 40]);

  useEffect(() => {
    if (reducedMotion) return;

    const section = heroRef.current;
    if (!section) return;

    const onMouseMove = (event: MouseEvent) => {
      const rect = section.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width - 0.5) * 24;
      const y = ((event.clientY - rect.top) / rect.height - 0.5) * 16;
      setMouseOffset({ x, y });
    };

    const onMouseLeave = () => setMouseOffset({ x: 0, y: 0 });

    section.addEventListener('mousemove', onMouseMove, { passive: true });
    section.addEventListener('mouseleave', onMouseLeave);
    return () => {
      section.removeEventListener('mousemove', onMouseMove);
      section.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [reducedMotion]);

  let wordIndex = 0;

  return (
    <section
      ref={heroRef}
      className="relative flex min-h-screen items-center justify-center overflow-hidden"
    >
      <motion.div className="absolute inset-0" style={{ y: heroBgY }}>
        <motion.img
          src={RESTAURANT_IMAGES.warmInterior}
          alt="Restaurant dining room"
          className="h-[120%] w-full object-cover object-[38%_48%] sm:object-[42%_50%] lg:object-center will-change-transform"
          aria-hidden
          style={{
            x: reducedMotion ? 0 : mouseOffset.x,
            y: reducedMotion ? 0 : mouseOffset.y,
          }}
        />
        <div className="partner-hero-gradient-overlay absolute inset-0" />
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(255,109,0,0.18),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(229,57,53,0.22),_transparent_45%)]"
          aria-hidden
        />
        <div className="partner-hero-noise pointer-events-none absolute inset-0" aria-hidden />
      </motion.div>

      <FloatingParticles enabled={!reducedMotion} />

      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-24 h-80 w-80 rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute -left-20 bottom-16 h-72 w-72 rounded-full bg-orange-400/15 blur-3xl" />
      </div>

      <motion.div
        style={{ y: heroContentY }}
        className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-12 px-5 py-28 text-center lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:text-left"
      >
        <div className="relative">
          {/* Soft ambient vignette — headline zone only, no rectangular edges */}
          <div
            className="partner-hero-vignette-layer absolute inset-x-0 top-0 z-0 h-[260px] sm:h-[290px] lg:right-8 lg:h-[280px]"
            aria-hidden
          >
            <div className="partner-hero-vignette-blob partner-hero-vignette-blob--headline" />
            <div className="partner-hero-vignette-blob partner-hero-vignette-blob--warm" />
            <div className="partner-hero-vignette-blob partner-hero-vignette-blob--badge" />
          </div>

          <div className="relative z-[1]">
          <motion.span
            initial={reducedMotion ? false : { opacity: 0, scale: 0.88, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22 }}
            className="partner-hero-text-safe partner-hero-badge-shimmer relative inline-flex overflow-hidden items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm"
          >
            <Sparkles className="relative z-[1] h-4 w-4 text-orange-200" />
            <span className="relative z-[1]">India&apos;s fastest growing food platform</span>
          </motion.span>

          <h1 className="partner-hero-text-safe mt-6 font-heading text-[36px] font-extrabold leading-[1.08] sm:text-[56px] lg:text-[60px]">
            <span className="block">
              {HEADLINE_LINE_1.map((word) => {
                const idx = wordIndex++;
                const isAccent = word === 'your';
                return (
                  <span key={word} className="mr-[0.28em] last:mr-0">
                    <StaggeredWord
                      word={word}
                      index={idx}
                      isAccent={isAccent}
                      className="text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]"
                    />
                  </span>
                );
              })}
            </span>
            <span className="mt-1 block">
              {HEADLINE_LINE_2.map((word) => {
                const idx = wordIndex++;
                const isBrand = word === 'ReserveBites';
                return (
                  <span key={word} className="mr-[0.28em] last:mr-0">
                    <StaggeredWord
                      word={word}
                      index={idx}
                      isBrand={isBrand}
                      className="text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]"
                    />
                  </span>
                );
              })}
            </span>
          </h1>

          <motion.p
            initial={reducedMotion ? false : 'hidden'}
            animate="visible"
            variants={fadeUp}
            transition={{ delay: 0.42, duration: 0.5 }}
            className="partner-hero-subtext-safe mt-5 text-lg text-white sm:text-xl"
          >
            Join 10,000+ restaurants reaching more hungry customers every day
          </motion.p>

          <motion.div
            initial={reducedMotion ? false : 'hidden'}
            animate="visible"
            variants={fadeUp}
            transition={{ delay: 0.52, duration: 0.5 }}
            className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start"
          >
            {isOwnerSession ? (
              <>
                {hasApprovedRestaurant && (
                  <Link to="/restaurant-panel" className={CTA_DASHBOARD}>
                    <LayoutDashboard className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
                    Open Dashboard
                  </Link>
                )}
                <Link to="/restaurant/register" className={CTA_PRIMARY}>
                  <PlusCircle className="h-5 w-5" />
                  Register your restaurant
                </Link>
                <Link to="/restaurant/application" className={CTA_SECONDARY}>
                  <ClipboardList className="h-5 w-5" />
                  View applications
                </Link>
              </>
            ) : (
              <>
                <Link to="/restaurant/register" className={CTA_PRIMARY}>
                  <PlusCircle className="h-5 w-5" />
                  {hasDraft && !hasApplication ? 'Continue registration' : 'Register your restaurant'}
                  <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                {hasApplication ? (
                  <Link to="/restaurant/application" className={CTA_SECONDARY}>
                    <ClipboardList className="h-5 w-5" />
                    View your application
                  </Link>
                ) : null}
                <Link to="/restaurant/login" className={CTA_OUTLINE}>
                  <User className="h-5 w-5" />
                  Already a partner? Login
                </Link>
              </>
            )}
          </motion.div>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {STATS.map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={reducedMotion ? false : 'hidden'}
                animate="visible"
                variants={fadeUp}
                transition={{ delay: 0.62 + i * 0.12, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl border border-white/20 bg-white/[0.08] px-4 py-4 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] backdrop-blur-xl transition-[transform,border-color,background-color] duration-300 ease hover:border-white/30 hover:bg-white/[0.12] lg:text-left"
              >
                <div className="mb-2 flex items-center justify-center gap-2 lg:justify-start">
                  <stat.Icon className="h-5 w-5 text-orange-300" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
                    {stat.label}
                  </span>
                </div>
                <p className="partner-hero-text-safe font-heading text-2xl font-extrabold text-white sm:text-3xl">
                  <AnimatedCounter
                    end={stat.end}
                    suffix={stat.suffix}
                    decimals={stat.decimals ?? 0}
                  />
                </p>
              </motion.div>
            ))}
          </div>
          </div>
        </div>

        <PartnerHeroShowcase />
      </motion.div>
    </section>
  );
};

export default PartnerHeroSection;
