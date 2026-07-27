import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

export type AuthShowcaseSlide = {
  image: string;
  title: string;
  subtitle: string;
};

type AuthSplitLayoutProps = {
  children: ReactNode;
  slides: AuthShowcaseSlide[];
  brandLabel?: string;
  brandHref?: string;
  accent?: 'orange' | 'rose' | 'slate';
  className?: string;
};

const accentMap = {
  orange: {
    badge: 'bg-orange-500/20 text-orange-50 ring-orange-300/30',
    dot: 'bg-orange-400',
    overlay: 'from-black/80 via-black/45 to-orange-950/40',
  },
  rose: {
    badge: 'bg-rose-500/20 text-rose-50 ring-rose-300/30',
    dot: 'bg-rose-400',
    overlay: 'from-black/80 via-black/45 to-rose-950/40',
  },
  slate: {
    badge: 'bg-white/15 text-white ring-white/20',
    dot: 'bg-white',
    overlay: 'from-black/85 via-black/50 to-slate-950/50',
  },
} as const;

const AuthSplitLayout = ({
  children,
  slides,
  brandLabel = 'ReserveBites',
  brandHref = '/',
  accent = 'orange',
  className,
}: AuthSplitLayoutProps) => {
  const [index, setIndex] = useState(0);
  const theme = accentMap[accent];
  const active = slides[index] ?? slides[0];

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  return (
    <div className={cn('min-h-screen bg-[#f7f4f1]', className)}>
      <div className="grid min-h-screen lg:grid-cols-2">
        <aside className="relative hidden overflow-hidden lg:block">
          <AnimatePresence mode="wait">
            <motion.div
              key={active?.image ?? index}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="absolute inset-0"
            >
              <img
                src={active?.image}
                alt=""
                className="h-full w-full object-cover"
              />
            </motion.div>
          </AnimatePresence>

          <div className={cn('absolute inset-0 bg-gradient-to-t', theme.overlay)} />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.12),transparent_45%)]" />

          <div className="relative z-10 flex h-full flex-col justify-between p-10 text-white">
            <Link to={brandHref} className="inline-flex w-fit items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-sm font-bold backdrop-blur">
                RB
              </span>
              <span className="text-lg font-bold tracking-tight">{brandLabel}</span>
            </Link>

            <div className="max-w-lg space-y-4">
              <span
                className={cn(
                  'inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ring-1',
                  theme.badge,
                )}
              >
                Welcome back
              </span>
              <AnimatePresence mode="wait">
                <motion.div
                  key={active?.title ?? index}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="font-heading text-4xl font-bold leading-tight xl:text-5xl">
                    {active?.title}
                  </h2>
                  <p className="mt-3 text-base leading-relaxed text-white/85 xl:text-lg">
                    {active?.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="flex items-center gap-2 pt-2">
                {slides.map((slide, i) => (
                  <button
                    key={slide.image}
                    type="button"
                    aria-label={`Show slide ${i + 1}`}
                    onClick={() => setIndex(i)}
                    className={cn(
                      'h-1.5 rounded-full transition-all',
                      i === index ? cn('w-8', theme.dot) : 'w-1.5 bg-white/35 hover:bg-white/55',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </aside>

        <main className="relative flex items-center justify-center px-4 py-10 sm:px-8 lg:px-12">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -right-16 top-10 h-56 w-56 rounded-full bg-orange-200/30 blur-3xl" />
            <div className="absolute -left-10 bottom-8 h-48 w-48 rounded-full bg-amber-100/50 blur-3xl" />
          </div>
          <div className="relative w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default AuthSplitLayout;
