import type { LucideIcon } from 'lucide-react';
import { Rocket, ShieldCheck, SquareMenu, UserPlus } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import {
  partnerGlassCard,
  partnerSectionEyebrow,
  partnerSectionHeading,
} from '@/components/restaurant-auth/partnerLandingTheme';
import { cn } from '@/lib/utils';

const STEP_STAGGER = 0.12;
const STEP_DURATION = 0.5;
const LINE_DRAW_DELAY = 4 * STEP_STAGGER + 0.25;
const LINE_DRAW_DURATION = 1.1;
const CIRCLE_LIGHT_STAGGER = LINE_DRAW_DURATION / 4;

const STEPS = [
  {
    title: 'Register',
    desc: 'Create your partner account',
    Icon: UserPlus,
  },
  {
    title: 'Get Verified',
    desc: 'Submit documents for review',
    Icon: ShieldCheck,
  },
  {
    title: 'Set Up Menu',
    desc: 'Add menu, photos and timings',
    Icon: SquareMenu,
  },
  {
    title: 'Start Receiving Orders',
    desc: 'Go live on ReserveBites',
    Icon: Rocket,
  },
] as const;

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0 },
};

type StepCircleProps = {
  index: number;
  Icon: LucideIcon;
  reducedMotion: boolean | null;
};

function StepCircle({ index, Icon, reducedMotion }: StepCircleProps) {
  const lightDelay = LINE_DRAW_DELAY + index * CIRCLE_LIGHT_STAGGER;

  return (
    <motion.div
      className="relative mx-auto h-[4.5rem] w-[4.5rem] shrink-0"
      initial={reducedMotion ? false : { scale: 0.92 }}
      whileInView={reducedMotion ? undefined : { scale: [0.92, 1.07, 1] }}
      viewport={{ once: true }}
      transition={{
        delay: lightDelay,
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={
        reducedMotion
          ? undefined
          : { scale: 1.06, rotate: 3, transition: { duration: 0.25 } }
      }
    >
      <div className="absolute inset-0 overflow-hidden rounded-full" aria-hidden>
        <div
          className="partner-step-glow absolute inset-0 rounded-full"
          style={reducedMotion ? undefined : { animationDelay: `${index * 0.5}s` }}
        />
      </div>

      <div className="absolute inset-0 grid place-items-center">
        <div className="relative flex h-[3.75rem] w-[3.75rem] items-center justify-center rounded-full bg-[radial-gradient(circle_at_32%_28%,_#fdba74,_#f97316_42%,_#dc2626_88%)] p-[2px] shadow-[0_0_28px_rgba(249,115,22,0.4),0_4px_16px_rgba(0,0,0,0.3)] ring-2 ring-white/20 transition-[box-shadow,transform] duration-300 ease group-hover:shadow-[0_0_40px_rgba(249,115,22,0.55),0_6px_20px_rgba(0,0,0,0.35)]">
          <div className="flex h-full w-full items-center justify-center rounded-full border border-white/25 bg-[radial-gradient(circle_at_40%_35%,_rgba(255,255,255,0.18),_transparent_55%)]">
            <Icon className="h-6 w-6 text-white drop-shadow-sm" strokeWidth={2} />
          </div>
        </div>
      </div>

      <span className="absolute right-0 top-0 flex h-5 w-5 items-center justify-center rounded-full bg-[#1a1008] text-[10px] font-extrabold text-orange-200 ring-1 ring-orange-400/45">
        {index + 1}
      </span>
    </motion.div>
  );
}

function ConnectingPath({ reducedMotion }: { reducedMotion: boolean | null }) {
  return (
    <div
      className="pointer-events-none absolute left-[6%] right-[6%] top-7 z-0 hidden h-4 lg:block"
      aria-hidden
    >
      <svg
        className="h-full w-full overflow-visible"
        viewBox="0 0 1000 16"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient id="partner-step-line-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(249,115,22,0)" />
            <stop offset="12%" stopColor="rgba(249,115,22,0.35)" />
            <stop offset="50%" stopColor="rgba(251,146,60,0.85)" />
            <stop offset="88%" stopColor="rgba(239,68,68,0.55)" />
            <stop offset="100%" stopColor="rgba(249,115,22,0)" />
          </linearGradient>
          <filter id="partner-step-line-glow" x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <motion.path
          d="M 40 8 L 960 8"
          stroke="url(#partner-step-line-gradient)"
          strokeWidth="3"
          strokeLinecap="round"
          filter="url(#partner-step-line-glow)"
          initial={reducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.6 }}
          whileInView={{ pathLength: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : {
                  pathLength: {
                    delay: LINE_DRAW_DELAY,
                    duration: LINE_DRAW_DURATION,
                    ease: [0.22, 1, 0.36, 1],
                  },
                  opacity: { delay: LINE_DRAW_DELAY, duration: 0.3 },
                }
          }
        />
      </svg>
    </div>
  );
}

const PartnerHowItWorksSection = () => {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden px-5 py-24 sm:px-8">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#352218] via-[#1a1008] to-[#0f0a08]"
        aria-hidden
      />
      <div
        className="partner-step-dot-grid pointer-events-none absolute inset-0 opacity-60"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_55%_25%,_rgba(255,109,0,0.14),_transparent_58%),radial-gradient(ellipse_at_15%_75%,_rgba(229,57,53,0.1),_transparent_48%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-16 top-1/3 h-56 w-56 rounded-full bg-orange-500/12 blur-[90px]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-10 bottom-1/4 h-48 w-64 rounded-full bg-red-600/10 blur-[80px]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-6xl">
        <motion.div
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          variants={fadeUp}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-20 text-center lg:mb-24"
        >
          <p className={partnerSectionEyebrow}>Simple process</p>
          <h2 className={cn(partnerSectionHeading, 'text-white')}>How it works</h2>
        </motion.div>

        <div className="relative">
          <ConnectingPath reducedMotion={reducedMotion} />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {STEPS.map((step, i) => (
              <motion.article
                key={step.title}
                initial={reducedMotion ? false : 'hidden'}
                whileInView="visible"
                viewport={{ once: true, margin: '-50px' }}
                variants={fadeUp}
                transition={{
                  delay: i * STEP_STAGGER,
                  duration: STEP_DURATION,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={reducedMotion ? undefined : { y: -6 }}
                className={cn(
                  'group relative z-10 text-center',
                  partnerGlassCard,
                  'border-white/12 hover:border-orange-300/30 hover:shadow-[0_14px_36px_rgba(229,57,53,0.1)]',
                )}
              >
                <div
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-orange-500/[0.08] to-red-500/[0.05]"
                  aria-hidden
                />

                <div className="relative flex flex-col items-center px-4 pb-6 pt-2">
                  <StepCircle index={i} Icon={step.Icon} reducedMotion={reducedMotion} />

                  <h3 className="relative z-[1] mt-6 text-base font-bold text-white sm:text-lg">
                    {step.title}
                  </h3>
                  <p className="relative z-[1] mt-2 min-h-[2.75rem] max-w-[220px] text-sm leading-relaxed text-white/60">
                    {step.desc}
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PartnerHowItWorksSection;
