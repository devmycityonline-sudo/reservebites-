import type { LucideIcon } from 'lucide-react';
import {
  CalendarCheck,
  ChefHat,
  ClipboardList,
  Headphones,
  LayoutGrid,
  ListOrdered,
  Megaphone,
  Monitor,
  MonitorSmartphone,
  QrCode,
  Smartphone,
  Star,
  Store,
  Tablet,
  UserCog,
  Users,
  Layers,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import {
  partnerGlassCard,
  partnerIconBadge,
  partnerSectionEyebrow,
  partnerSectionHeading,
} from '@/components/restaurant-auth/partnerLandingTheme';
import { cn } from '@/lib/utils';

type Feature = {
  title: string;
  description: string;
  Icon: LucideIcon;
  iconGlow: string;
};

const FEATURES: Feature[] = [
  {
    title: 'POS',
    description: 'Fast billing and payments at the counter',
    Icon: MonitorSmartphone,
    iconGlow: 'from-orange-500/50 to-red-500/40',
  },
  {
    title: 'Captain App',
    description: 'Floor staff take orders from any table',
    Icon: Smartphone,
    iconGlow: 'from-amber-500/50 to-orange-500/40',
  },
  {
    title: 'KOT',
    description: 'Kitchen order tickets printed or routed instantly',
    Icon: ClipboardList,
    iconGlow: 'from-orange-400/50 to-rose-500/40',
  },
  {
    title: 'KDS',
    description: 'Kitchen display screens for live prep status',
    Icon: Monitor,
    iconGlow: 'from-red-500/45 to-orange-500/40',
  },
  {
    title: 'CRM',
    description: 'Know guests, preferences, and visit history',
    Icon: Users,
    iconGlow: 'from-orange-500/50 to-amber-500/35',
  },
  {
    title: 'Table Management',
    description: 'Floor plan, seating, and turnaround in one view',
    Icon: LayoutGrid,
    iconGlow: 'from-amber-500/50 to-red-500/35',
  },
  {
    title: 'Waiting Queue',
    description: 'Manage walk-ins and notify guests when ready',
    Icon: ListOrdered,
    iconGlow: 'from-orange-500/45 to-rose-500/40',
  },
  {
    title: 'Kiosk',
    description: 'Self-service ordering for faster throughput',
    Icon: Tablet,
    iconGlow: 'from-red-500/40 to-orange-400/45',
  },
  {
    title: 'QR Menu',
    description: 'Contactless digital menus guests open on phone',
    Icon: QrCode,
    iconGlow: 'from-orange-400/50 to-amber-500/40',
  },
  {
    title: 'Advance Booking',
    description: 'Table reservations booked ahead of time',
    Icon: CalendarCheck,
    iconGlow: 'from-amber-500/45 to-orange-500/40',
  },
  {
    title: 'Digital Promotion',
    description: 'Offers, campaigns, and in-app promotions',
    Icon: Megaphone,
    iconGlow: 'from-orange-500/50 to-red-500/35',
  },
  {
    title: 'Multi Platform',
    description: 'Dine-in, delivery, takeaway — one system',
    Icon: Layers,
    iconGlow: 'from-rose-500/40 to-orange-500/45',
  },
  {
    title: 'Staff Management',
    description: 'Roles, shifts, and access for your team',
    Icon: UserCog,
    iconGlow: 'from-orange-500/45 to-amber-500/40',
  },
  {
    title: 'Feedback & Review',
    description: 'Collect ratings and act on guest feedback',
    Icon: Star,
    iconGlow: 'from-amber-500/50 to-orange-400/40',
  },
  {
    title: 'Customer Service',
    description: 'Support tools to resolve issues quickly',
    Icon: Headphones,
    iconGlow: 'from-orange-400/50 to-red-500/40',
  },
  {
    title: 'Fit to Any Restaurant',
    description: 'Works for cafés, QSRs, fine dining, and more',
    Icon: Store,
    iconGlow: 'from-red-500/45 to-amber-500/40',
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

const PartnerWhatYouGetSection = () => {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden px-5 py-24 sm:px-8">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0f0a08] via-[#1a1008] to-[#2a1810]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_15%,_rgba(255,109,0,0.12),_transparent_55%),radial-gradient(ellipse_at_20%_80%,_rgba(229,57,53,0.1),_transparent_50%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-20 top-1/4 h-64 w-64 rounded-full bg-orange-500/10 blur-[100px]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-6xl">
        <motion.div
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          variants={fadeUp}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-12 text-center sm:mb-14"
        >
          <p className={partnerSectionEyebrow}>Full restaurant suite</p>
          <h2 className={cn(partnerSectionHeading, 'text-white')}>
            <span className="bg-gradient-to-b from-white to-orange-100 bg-clip-text text-transparent">
              What you will get
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">
            One platform for front of house, kitchen, and growth — built for real restaurant ops.
          </p>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {FEATURES.map((feature, i) => (
            <motion.article
              key={feature.title}
              initial={reducedMotion ? false : 'hidden'}
              whileInView="visible"
              viewport={{ once: true, margin: '-40px' }}
              variants={fadeUp}
              transition={{
                delay: Math.min(i * 0.04, 0.4),
                duration: 0.45,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={reducedMotion ? undefined : { y: -4 }}
              className="group"
            >
              <div
                className={cn(
                  partnerGlassCard,
                  'relative h-full border-white/12 p-5 hover:border-orange-300/30 hover:shadow-[0_14px_36px_rgba(229,57,53,0.1)]',
                )}
              >
                <div
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-orange-500/[0.07] to-red-500/[0.04] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  aria-hidden
                />
                <div className="relative">
                  <div
                    className={cn(
                      partnerIconBadge,
                      'mb-4 bg-gradient-to-br transition-[transform,box-shadow] duration-300 group-hover:scale-105 group-hover:shadow-[0_0_28px_rgba(249,115,22,0.35)]',
                      feature.iconGlow,
                    )}
                  >
                    <feature.Icon className="h-5 w-5 text-white" strokeWidth={2} aria-hidden />
                  </div>
                  <h3 className="text-base font-bold text-white">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/60">{feature.description}</p>
                </div>
              </div>
            </motion.article>
          ))}
        </div>

        <motion.p
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="mt-10 flex items-center justify-center gap-2 text-center text-sm font-medium text-orange-200/80"
        >
          <ChefHat className="h-4 w-4 shrink-0 text-orange-400" aria-hidden />
          From cloud kitchen to fine dining — ReserveBites adapts to your floor.
        </motion.p>
      </div>
    </section>
  );
};

export default PartnerWhatYouGetSection;
