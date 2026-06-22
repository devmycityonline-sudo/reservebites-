import { BarChart3, Rocket, Wallet } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import {
  partnerGlassCard,
  partnerIconBadge,
  partnerSectionEyebrow,
  partnerSectionHeading,
} from '@/components/restaurant-auth/partnerLandingTheme';
import { cn } from '@/lib/utils';

const BENEFITS = [
  {
    Icon: BarChart3,
    iconGlow: 'from-orange-500/50 to-red-500/40',
    title: 'Smart Dashboard',
    description: 'Track orders, revenue and customer insights in real time',
  },
  {
    Icon: Rocket,
    iconGlow: 'from-amber-500/50 to-orange-500/40',
    title: 'Go Live Fast',
    description: 'Simple setup, fast verification, start getting orders in 48 hours',
  },
  {
    Icon: Wallet,
    iconGlow: 'from-orange-400/50 to-rose-500/40',
    title: 'Weekly Payouts',
    description: 'Transparent earnings with direct bank transfers every week',
  },
] as const;

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0 },
};

const PartnerBenefitsSection = () => {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden px-5 py-24 sm:px-8">
      {/* Smooth transition from hero dark into warm tones */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1a1008] via-[#2a1810] to-[#352218]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,_rgba(255,109,0,0.14),_transparent_55%),radial-gradient(ellipse_at_80%_60%,_rgba(229,57,53,0.08),_transparent_50%)]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-6xl">
        <motion.div
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          variants={fadeUp}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-12 text-center"
        >
          <p className={partnerSectionEyebrow}>Why partner with us</p>
          <h2 className={cn(partnerSectionHeading, 'text-white sm:text-white')}>
            <span className="bg-gradient-to-b from-white to-orange-100 bg-clip-text text-transparent">
              Everything you need to scale
            </span>
          </h2>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-3 md:gap-8">
          {BENEFITS.map((b, i) => (
            <motion.div
              key={b.title}
              initial={reducedMotion ? false : 'hidden'}
              whileInView="visible"
              viewport={{ once: true, margin: '-60px' }}
              variants={fadeUp}
              transition={{
                delay: i * 0.12,
                duration: 0.55,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={reducedMotion ? undefined : { y: -6 }}
              className="partner-showcase-card group relative"
            >
              <div className="partner-showcase-border partner-showcase-elevation-mid rounded-2xl p-px transition-[box-shadow] duration-300 ease">
                <div
                  className={cn(
                    'relative rounded-[15px] p-6',
                    partnerGlassCard,
                    'border-0 bg-white/[0.08] shadow-none hover:translate-y-0 hover:shadow-none',
                  )}
                >
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[15px] bg-gradient-to-br from-orange-500/[0.06] to-red-500/[0.04] opacity-0 transition-opacity duration-300 ease group-hover:opacity-100"
                    aria-hidden
                  />

                  <div className="relative">
                    <div
                      className={cn(
                        partnerIconBadge,
                        'mb-5 bg-gradient-to-br transition-[transform,box-shadow] duration-300 ease group-hover:scale-105 group-hover:shadow-[0_0_28px_rgba(249,115,22,0.35)]',
                        b.iconGlow,
                      )}
                    >
                      <b.Icon className="h-5 w-5 text-white" strokeWidth={2} />
                    </div>
                    <h3 className="text-lg font-bold text-white">{b.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/65">{b.description}</p>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PartnerBenefitsSection;
