import type { LucideIcon } from 'lucide-react';
import {
  Camera,
  ChefHat,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import { cn } from '@/lib/utils';

/** Unified corner radius for all showcase surfaces */
const RADIUS = 'rounded-2xl';
const RADIUS_INNER = 'rounded-[15px]';

const SHOWCASE_CARDS = {
  primary: {
    title: 'Packed tables',
    image:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
    Icon: ChefHat,
    elevation: 'high' as const,
    rotate: 0,
    entranceDelay: 0.45,
    className: 'left-0 top-0 z-10 w-[55%]',
    imageClassName: 'h-[340px]',
    labelPosition: 'top-left' as const,
    showSubtitle: false,
    subtitle: '',
  },
  energy: {
    title: 'High energy service',
    subtitle: 'In service',
    image:
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
    Icon: Store,
    elevation: 'mid' as const,
    rotate: 2,
    entranceDelay: 0.58,
    className: 'left-[48%] top-0 z-20 w-[44%]',
    imageClassName: 'h-[172px]',
    labelPosition: 'bottom-right' as const,
    showSubtitle: true,
  },
  growth: {
    title: 'Partner growth',
    subtitle: 'Scaling up',
    image:
      'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=900&q=80',
    Icon: Sparkles,
    elevation: 'mid' as const,
    rotate: -2,
    entranceDelay: 0.72,
    className: 'right-0 top-[188px] z-[15] w-[42%]',
    imageClassName: 'h-[160px]',
    labelPosition: 'bottom-left' as const,
    showSubtitle: true,
  },
} as const;

const LIVE_FLOW_CHIPS = [
  {
    label: 'Secure signup',
    value: 'Verified onboarding',
    Icon: ShieldCheck,
  },
  {
    label: 'Real photos',
    value: 'Showcase your dishes',
    Icon: Camera,
  },
  {
    label: 'Easy actions',
    value: 'Register and track',
    Icon: MousePointerClick,
  },
  {
    label: 'Interactive',
    value: 'Modern, smooth UI',
    Icon: Sparkles,
  },
] as const;

const ELEVATION_CLASS = {
  low: 'partner-showcase-elevation-low',
  mid: 'partner-showcase-elevation-mid',
  high: 'partner-showcase-elevation-high',
} as const;

type ShowcaseImageCardProps = {
  title: string;
  subtitle?: string;
  showSubtitle?: boolean;
  image: string;
  Icon: LucideIcon;
  elevation: keyof typeof ELEVATION_CLASS;
  rotate: number;
  entranceDelay: number;
  className?: string;
  imageClassName?: string;
  labelPosition?: 'top-left' | 'bottom-left' | 'bottom-right';
  featured?: boolean;
};

function LiveBroadcastDot() {
  const reducedMotion = useReducedMotion();

  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
      {!reducedMotion && (
        <span className="partner-live-ring absolute inline-flex h-full w-full rounded-full bg-orange-400/80" />
      )}
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
    </span>
  );
}

function ShowcaseImageCard({
  title,
  subtitle = '',
  showSubtitle = true,
  image,
  Icon,
  elevation,
  rotate,
  entranceDelay,
  className,
  imageClassName,
  labelPosition = 'bottom-left',
  featured = false,
}: ShowcaseImageCardProps) {
  const reducedMotion = useReducedMotion();

  const labelPositionClass = {
    'top-left': 'top-3.5 left-3.5 right-3.5 max-w-[calc(100%-1.75rem)]',
    'bottom-left': 'bottom-3.5 left-3.5 right-3.5 max-w-[calc(100%-1.75rem)]',
    'bottom-right': 'bottom-3.5 right-3.5 left-3.5 max-w-[calc(100%-1.75rem)]',
  }[labelPosition];

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, x: 28, y: 12 }}
      animate={
        reducedMotion
          ? { opacity: 1, x: 0, y: 0, rotate: 0 }
          : { opacity: 1, x: 0, y: 0, rotate }
      }
      transition={{
        opacity: { delay: entranceDelay, duration: 0.55, ease: [0.22, 1, 0.36, 1] },
        x: { delay: entranceDelay, duration: 0.55, ease: [0.22, 1, 0.36, 1] },
        y: { delay: entranceDelay, duration: 0.55 },
        rotate: { delay: entranceDelay, duration: 0.55 },
      }}
      whileHover={
        reducedMotion
          ? undefined
          : {
              y: -6,
              scale: 1.015,
              rotate: 0,
              transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
            }
      }
      className={cn('partner-showcase-card group absolute will-change-transform', className)}
    >
      <div
        className={cn(
          RADIUS,
          'p-px transition-[box-shadow] duration-300 ease-out',
          featured ? 'partner-showcase-border' : 'border border-white/15 bg-white/[0.04]',
          ELEVATION_CLASS[elevation],
        )}
      >
        <div className={cn('overflow-hidden bg-black/20 backdrop-blur-md', RADIUS_INNER)}>
          <div className={cn('relative overflow-hidden', imageClassName)}>
            <img
              src={image}
              alt={title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-out will-change-transform group-hover:scale-[1.04]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" />

            <div
              className={cn(
                'absolute flex items-center gap-2 border border-white/15 bg-black/30 px-2.5 py-1.5 text-white backdrop-blur-sm',
                labelPosition === 'top-left' ? 'rounded-xl' : 'rounded-xl',
                labelPositionClass,
              )}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10">
                <Icon className="h-3 w-3 text-orange-100" strokeWidth={2} />
              </span>
              <div className="min-w-0 text-left">
                {showSubtitle && subtitle ? (
                  <p className="truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-white/55">
                    {subtitle}
                  </p>
                ) : null}
                <p className="truncate text-[11px] font-semibold leading-tight">{title}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function LivePartnerFlowPanel({ entranceDelay }: { entranceDelay: number }) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: entranceDelay, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 w-full"
    >
      <div
        className={cn(
          RADIUS,
          'border border-white/12 bg-white/[0.06] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-xl',
          ELEVATION_CLASS.mid,
        )}
      >
        <div className="mb-4 h-px w-full bg-gradient-to-r from-transparent via-orange-400/40 to-transparent" />

        <div>
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white/70">
            <LiveBroadcastDot />
            Live partner flow
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-white">
            Built to feel fast, modern, and trustworthy
          </h3>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3.5">
          {LIVE_FLOW_CHIPS.map((chip, i) => (
            <motion.div
              key={chip.label}
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: entranceDelay + 0.12 + i * 0.1, duration: 0.4, ease: 'easeOut' }}
              whileHover={reducedMotion ? undefined : { y: -2 }}
              className="partner-showcase-chip flex h-full min-h-[92px] cursor-default items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition-[border-color,background-color,transform] duration-300 ease hover:border-white/20 hover:bg-white/[0.07]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10">
                <chip.Icon className="h-3.5 w-3.5 text-orange-100" strokeWidth={2} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <p className="text-[11px] font-semibold leading-tight text-white">{chip.label}</p>
                <p className="mt-1 text-[10px] leading-snug text-white/55">{chip.value}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

const PartnerHeroShowcase = () => {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35, duration: 0.5 }}
      className="hidden w-full lg:block"
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-7 xl:max-w-[540px]">
        {/* Image cluster — separate from panel, no overlap */}
        <div className="relative h-[360px] w-full overflow-visible px-2 pt-2">
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            <div className="absolute left-4 top-10 h-36 w-36 rounded-full bg-orange-500/15 blur-[64px]" />
            <div className="absolute right-2 top-20 h-28 w-28 rounded-full bg-red-500/10 blur-[56px]" />
          </div>

          <ShowcaseImageCard
            {...SHOWCASE_CARDS.primary}
            featured
            labelPosition={SHOWCASE_CARDS.primary.labelPosition}
          />
          <ShowcaseImageCard
            {...SHOWCASE_CARDS.energy}
            elevation="low"
            labelPosition={SHOWCASE_CARDS.energy.labelPosition}
          />
          <ShowcaseImageCard
            {...SHOWCASE_CARDS.growth}
            elevation="low"
            labelPosition={SHOWCASE_CARDS.growth.labelPosition}
          />
        </div>

        {/* 28px gap (gap-7) between cluster and panel */}
        <LivePartnerFlowPanel entranceDelay={0.85} />
      </div>
    </motion.div>
  );
};

export default PartnerHeroShowcase;
