import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  ChefHat,
  ClipboardList,
  Facebook,
  Instagram,
  LayoutDashboard,
  Linkedin,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Rocket,
  Sparkles,
  Star,
  Store,
  Twitter,
  User,
  Wallet,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { getRegistrationStatus, getOwnerApplications } from '@/services/ownerRegisterService';
import { getStoredPartnerApplication } from '@/utils/partnerApplicationStorage';
import { getActivePartnerDraft } from '@/utils/partnerDraftStorage';
import { cn } from '@/lib/utils';

/** Dark, low-contrast restaurant interior — keeps hero text readable */
const HERO_BANNER_IMAGE =
  'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1920&q=80';

const BENEFITS = [
  {
    Icon: BarChart3,
    gradient: 'from-orange-500/20 to-red-500/20',
    iconGradient: 'from-blue-500 to-indigo-600',
    title: 'Smart Dashboard',
    description: 'Track orders, revenue and customer insights in real time',
  },
  {
    Icon: Rocket,
    gradient: 'from-emerald-500/20 to-teal-500/20',
    iconGradient: 'from-emerald-500 to-teal-600',
    title: 'Go Live Fast',
    description: 'Simple setup, fast verification, start getting orders in 48 hours',
  },
  {
    Icon: Wallet,
    gradient: 'from-violet-500/20 to-purple-500/20',
    iconGradient: 'from-violet-500 to-purple-600',
    title: 'Weekly Payouts',
    description: 'Transparent earnings with direct bank transfers every week',
  },
] as const;

const STEPS = [
  { title: 'Register', desc: 'Create your partner account' },
  { title: 'Get Verified', desc: 'Submit documents for review' },
  { title: 'Set Up Menu', desc: 'Add menu, photos and timings' },
  { title: 'Start Receiving Orders', desc: 'Go live on ReserveBites' },
] as const;

const HERO_SHOWCASE = [
  {
    title: 'Packed tables',
    image:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
    Icon: ChefHat,
  },
  {
    title: 'High energy service',
    image:
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
    Icon: Store,
  },
  {
    title: 'Partner growth',
    image:
      'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=900&q=80',
    Icon: Sparkles,
  },
] as const;

const STATS = [
  { Icon: Store, end: 10000, suffix: '+', label: 'Restaurants' },
  { Icon: Package, end: 3, suffix: 'L+', label: 'Monthly Orders', decimals: 0 },
  { Icon: Star, end: 4.5, suffix: '', label: 'Partner Rating', decimals: 1 },
] as const;

const FOOTER_LINKS = {
  Company: ['About Us', 'Careers', 'Blog', 'Press'],
  Support: ['Help Center', 'Partner Support', 'Contact Us', 'FAQs'],
  Legal: ['Terms of Service', 'Privacy Policy', 'Cookie Policy', 'Compliance'],
} as const;

const SOCIAL_LINKS = [
  { Icon: Instagram, label: 'Instagram', href: '#' },
  { Icon: Twitter, label: 'Twitter', href: '#' },
  { Icon: Linkedin, label: 'LinkedIn', href: '#' },
  { Icon: Facebook, label: 'Facebook', href: '#' },
] as const;

const CTA_PRIMARY =
  'inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary to-orange-500 px-8 py-4 text-base font-bold text-white shadow-lg shadow-primary/40 transition-all duration-300 ease hover:scale-105 hover:shadow-[0_0_32px_rgba(229,57,53,0.55)] sm:w-auto';

const CTA_SECONDARY =
  'inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-white/80 bg-white/10 px-8 py-4 text-base font-semibold text-white backdrop-blur-sm transition-all duration-300 ease hover:scale-105 hover:border-white hover:bg-white/20 hover:shadow-[0_0_24px_rgba(255,255,255,0.15)] sm:w-auto';

const CTA_OUTLINE =
  'inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-white/60 px-8 py-4 text-base font-semibold text-white transition-all duration-300 ease hover:scale-105 hover:border-white hover:bg-white/10 sm:w-auto';

const CTA_DASHBOARD =
  'inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 px-8 py-4 text-base font-bold text-white shadow-lg shadow-emerald-500/30 transition-all duration-300 ease hover:scale-105 hover:shadow-[0_0_28px_rgba(16,185,129,0.45)] sm:w-auto';

function AnimatedCounter({
  end,
  suffix = '',
  decimals = 0,
}: {
  end: number;
  suffix?: string;
  decimals?: number;
}) {
  const [value, setValue] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;

    const frames = 40;
    let frame = 0;
    const id = window.setInterval(() => {
      frame += 1;
      const progress = frame / frames;
      const eased = 1 - (1 - progress) ** 3;
      const next = end * eased;
      setValue(decimals > 0 ? Math.round(next * 10) / 10 : Math.round(next));
      if (frame >= frames) {
        setValue(end);
        window.clearInterval(id);
      }
    }, 30);

    return () => window.clearInterval(id);
  }, [started, end, decimals]);

  const display =
    decimals > 0
      ? value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : value.toLocaleString();

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}

function FloatingParticles() {
  const particles = Array.from({ length: 18 }, (_, i) => ({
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

const RestaurantHome = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hasApplication, setHasApplication] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [hasApprovedRestaurant, setHasApprovedRestaurant] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const { isAuthenticated, user, logout } = useAuth();
  const isOwnerSession = isAuthenticated && user?.role === 'restaurant_owner';
  const heroPrimary = HERO_SHOWCASE[0];
  const heroSecondary = HERO_SHOWCASE.slice(1);
  const HeroPrimaryIcon = heroPrimary.Icon;

  const { scrollY } = useScroll();
  const heroBgY = useTransform(scrollY, [0, 600], [0, 120]);
  const heroContentY = useTransform(scrollY, [0, 600], [0, 40]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setHasDraft(Boolean(getActivePartnerDraft()));
    const stored = getStoredPartnerApplication();
    if (stored) {
      setHasApplication(true);
    }
    if (isOwnerSession) {
      getRegistrationStatus()
        .then(({ data }) => setHasApplication(Boolean(data.approval_status)))
        .catch(() => setHasApplication(false));

      getOwnerApplications()
        .then(({ data }) => {
          const approved = data.applications?.some((a) => a.approval_status === 'approved');
          setHasApprovedRestaurant(approved || false);
        })
        .catch(() => setHasApprovedRestaurant(false));
    }
  }, [isOwnerSession]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const navOnHero = !scrolled;

  return (
    <div className="min-h-screen scroll-smooth bg-[#0f0a08]">
      <style>{`
        @keyframes partner-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-14px); }
        }
        .partner-mockup-float {
          animation: partner-float 5s ease-in-out infinite;
        }
      `}</style>

      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 transition-all duration-300 ease',
          scrolled
            ? 'border-b border-orange-200/30 bg-white/90 shadow-sm backdrop-blur-xl'
            : 'border-b border-white/10 bg-[#0f0a08]/80 backdrop-blur-xl',
        )}
      >
        <div className="mx-auto flex items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/restaurant" className="group flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-orange-500 shadow-lg shadow-primary/30 transition-transform duration-300 ease group-hover:scale-105">
              <Sparkles className="h-5 w-5 text-white" />
            </span>
            <div>
              <span
                className={cn(
                  'font-heading text-xl font-extrabold tracking-tight transition-colors duration-300 ease',
                  navOnHero ? 'text-white' : 'text-foreground',
                )}
              >
                ReserveBites
              </span>
              <span
                className={cn(
                  'ml-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors duration-300 ease',
                  navOnHero ? 'bg-white/15 text-orange-200' : 'bg-orange-50 text-primary',
                )}
              >
                for Business
              </span>
            </div>
          </Link>

          <div className="hidden items-center gap-3 sm:flex">
            {isOwnerSession ? (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary to-orange-500 text-white shadow-md transition-all duration-300 ease hover:scale-105 hover:shadow-lg hover:shadow-primary/40"
                  aria-label="Open profile menu"
                >
                  <User className="h-4 w-4" />
                </button>

                {profileOpen ? (
                  <div className="absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-xl shadow-orange-100/60">
                    <div className="border-b border-orange-50 px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Signed in as</p>
                      <p className="mt-1 truncate text-sm font-medium text-foreground">{user?.email}</p>
                    </div>
                    <div className="p-2">
                      <Link
                        to="/restaurant/application"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition-colors duration-300 ease hover:bg-orange-50"
                      >
                        <ClipboardList className="h-4 w-4" />
                        View applications
                      </Link>
                      <Link
                        to="/restaurant/register"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition-colors duration-300 ease hover:bg-orange-50"
                      >
                        <PlusCircle className="h-4 w-4" />
                        Register your restaurant
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          void logout('/restaurant');
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-red-600 transition-colors duration-300 ease hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Logout
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <Button
                  asChild
                  variant="outline"
                  className={cn(
                    'rounded-full transition-all duration-300 ease hover:scale-105',
                    navOnHero
                      ? 'border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white'
                      : 'border-orange-200',
                  )}
                >
                  <Link to="/restaurant/login">Login</Link>
                </Button>
                <Button
                  asChild
                  className="rounded-full bg-gradient-to-r from-primary to-orange-500 font-semibold shadow-lg shadow-primary/30 transition-all duration-300 ease hover:scale-105 hover:shadow-[0_0_24px_rgba(229,57,53,0.45)]"
                >
                  <Link to={hasApplication ? '/restaurant/application' : '/restaurant/register'}>
                    {hasApplication ? 'View your application' : 'Register your restaurant'}
                  </Link>
                </Button>
              </>
            )}
          </div>

          <button
            type="button"
            className={cn(
              'rounded-lg p-2 transition-colors duration-300 ease sm:hidden',
              navOnHero ? 'text-white' : 'text-foreground',
            )}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Menu"
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {menuOpen ? (
          <div
            className={cn(
              'border-t px-5 py-4 sm:hidden',
              scrolled ? 'border-orange-100 bg-white' : 'border-white/10 bg-[#1a1008]/95 backdrop-blur-xl',
            )}
          >
            <div className="flex flex-col gap-3">
              {isOwnerSession ? (
                <>
                  <div className="rounded-2xl border border-orange-100 bg-orange-50/60 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Signed in as</p>
                    <p className="mt-1 break-all text-sm font-medium text-foreground">{user?.email}</p>
                  </div>
                  <Button asChild variant="outline" className="w-full rounded-full border-orange-200">
                    <Link to="/restaurant/application" onClick={() => setMenuOpen(false)}>View applications</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full rounded-full border-orange-200">
                    <Link to="/restaurant/register" onClick={() => setMenuOpen(false)}>Register your restaurant</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => {
                      setMenuOpen(false);
                      void logout('/restaurant');
                    }}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" className="w-full rounded-full">
                    <Link to="/restaurant/login" onClick={() => setMenuOpen(false)}>Login</Link>
                  </Button>
                  <Button asChild className="w-full rounded-full bg-gradient-to-r from-primary to-orange-500">
                    <Link
                      to={hasApplication ? '/restaurant/application' : '/restaurant/register'}
                      onClick={() => setMenuOpen(false)}
                    >
                      {hasApplication ? 'View your application' : 'Register your restaurant'}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <section
        ref={heroRef}
        className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0f0a08]"
      >
        <motion.div className="absolute inset-0" style={{ y: heroBgY }}>
          <img
            src={HERO_BANNER_IMAGE}
            alt=""
            className="h-full w-full scale-105 object-cover opacity-40 brightness-[0.35] saturate-[0.5] blur-[2px]"
            aria-hidden
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0f0a08]/95 via-[#1a1008]/90 to-[#0f0a08]/98" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0f0a08]/98 via-[#1a1008]/75 to-[#0f0a08]/55" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,_rgba(255,109,0,0.12),_transparent_55%)]" />
        </motion.div>

        <FloatingParticles />

        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-24 top-24 h-80 w-80 rounded-full bg-primary/25 blur-3xl" />
          <div className="absolute -left-20 bottom-16 h-72 w-72 rounded-full bg-orange-400/15 blur-3xl" />
        </div>

        <motion.div
          style={{ y: heroContentY }}
          className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-12 px-5 py-28 text-center lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:text-left"
        >
          <div className="rounded-3xl border border-white/10 bg-black/35 p-6 shadow-2xl backdrop-blur-md sm:p-8 lg:p-10">
            <motion.span
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm"
            >
              <Sparkles className="h-4 w-4 text-orange-200" />
              India&apos;s fastest growing food platform
            </motion.span>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mt-6 font-heading text-[36px] font-extrabold leading-[1.08] sm:text-[56px] lg:text-[60px]"
            >
              <span className="bg-gradient-to-r from-amber-200 via-orange-400 to-red-500 bg-clip-text text-transparent drop-shadow-sm">
                Grow your restaurant
              </span>
              <br />
              <span className="text-white drop-shadow-md">with ReserveBites</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mt-5 text-lg font-medium text-white sm:text-xl"
            >
              Join 10,000+ restaurants reaching more hungry customers every day
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start"
            >
              {isOwnerSession ? (
                <>
                  {hasApprovedRestaurant && (
                    <Link to="/restaurant-panel" className={CTA_DASHBOARD}>
                      <LayoutDashboard className="h-5 w-5" />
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
                    <ArrowRight className="h-5 w-5" />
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

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45 }}
              className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-3"
            >
              {STATS.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/10 bg-white/10 px-4 py-4 text-center backdrop-blur-md transition-all duration-300 ease hover:border-white/25 hover:bg-white/15 lg:text-left"
                >
                  <div className="mb-2 flex items-center justify-center gap-2 lg:justify-start">
                    <stat.Icon className="h-5 w-5 text-orange-300" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-white/60">{stat.label}</span>
                  </div>
                  <p className="font-heading text-2xl font-extrabold text-white sm:text-3xl">
                    <AnimatedCounter end={stat.end} suffix={stat.suffix} decimals={stat.decimals ?? 0} />
                  </p>
                </div>
              ))}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
            className="partner-mockup-float hidden lg:block"
          >
            <div className="relative mx-auto max-w-[960px]">
              <div className="absolute -left-6 top-8 h-32 w-32 rounded-full bg-orange-400/20 blur-2xl" />
              <div className="absolute -right-6 bottom-10 h-36 w-36 rounded-full bg-white/10 blur-3xl" />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="overflow-hidden rounded-[28px] border border-white/15 bg-white/10 p-3 shadow-2xl shadow-black/40 backdrop-blur-xl sm:row-span-2">
                  <img
                    src={heroPrimary.image}
                    alt={heroPrimary.title}
                    className="h-full min-h-[360px] w-full rounded-[22px] object-cover transition duration-300 ease hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <div className="mt-3 flex items-center justify-between px-1 pb-1 text-white">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-white/60">Partner spotlight</p>
                      <p className="mt-1 text-lg font-bold">{heroPrimary.title}</p>
                    </div>
                    <HeroPrimaryIcon className="h-6 w-6 text-orange-200" />
                  </div>
                </div>

                {heroSecondary.map((card) => (
                  <div
                    key={card.title}
                    className="group overflow-hidden rounded-[28px] border border-white/15 bg-white/10 p-3 shadow-2xl shadow-black/40 backdrop-blur-xl transition-all duration-300 ease hover:-translate-y-1 hover:border-orange-300/30"
                  >
                    <div className="relative overflow-hidden rounded-[22px]">
                      <img
                        src={card.image}
                        alt={card.title}
                        className="h-48 w-full object-cover transition duration-300 ease group-hover:scale-[1.04]"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                      <div className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-transform duration-300 ease group-hover:scale-110">
                        <card.Icon className="h-5 w-5 text-white" />
                      </div>
                    </div>
                    <p className="mt-3 px-1 text-sm font-semibold text-white">{card.title}</p>
                  </div>
                ))}

                <div className="sm:col-span-2 rounded-[28px] border border-white/15 bg-white/10 p-5 text-white shadow-2xl shadow-black/40 backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-white/55">Live partner flow</p>
                      <h3 className="mt-2 text-xl font-bold">Built to feel fast, modern, and trustworthy</h3>
                    </div>
                    <div className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm">
                      <User className="h-4 w-4 text-orange-200" />
                      Secure signup
                    </div>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {[
                      { label: 'Real photos', value: 'Showcase your best dishes' },
                      { label: 'Easy actions', value: 'Login, register, and track applications' },
                      { label: 'Interactive', value: 'Smooth motion and modern UI' },
                    ].map((item) => (
                      <div key={item.label} className="rounded-2xl border border-white/10 bg-black/20 p-4 transition-all duration-300 ease hover:border-orange-300/30">
                        <p className="text-sm font-bold text-orange-200">{item.label}</p>
                        <p className="mt-2 text-sm text-white/80">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      <section className="bg-gradient-to-b from-white to-orange-50/40 px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12 text-center"
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Why partner with us</p>
            <h2 className="mt-3 font-heading text-3xl font-extrabold text-foreground sm:text-4xl">
              Everything you need to scale
            </h2>
          </motion.div>

          <div className="grid gap-8 md:grid-cols-3">
            {BENEFITS.map((b, i) => (
              <motion.div
                key={b.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="group relative overflow-hidden rounded-2xl border border-white/60 bg-white/50 p-6 shadow-lg backdrop-blur-xl transition-all duration-300 ease hover:-translate-y-2 hover:border-primary/40 hover:shadow-[0_20px_50px_rgba(229,57,53,0.15)]"
              >
                <div
                  className={cn(
                    'pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br opacity-0 transition-opacity duration-300 ease group-hover:opacity-100',
                    b.gradient,
                  )}
                />
                <div className="relative">
                  <div
                    className={cn(
                      'mb-5 inline-flex rounded-2xl bg-gradient-to-br p-4 shadow-lg transition-transform duration-300 ease group-hover:scale-110',
                      b.iconGradient,
                    )}
                  >
                    <b.Icon className="h-10 w-10 text-white" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-xl font-bold text-foreground">{b.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{b.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#0f0a08] px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-16 text-center"
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">Simple process</p>
            <h2 className="mt-3 font-heading text-3xl font-extrabold text-white sm:text-4xl">How it works</h2>
          </motion.div>

          <div className="relative">
            <div className="absolute left-[12%] right-[12%] top-6 hidden h-0.5 overflow-hidden lg:block">
              <motion.div
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: 'easeOut' }}
                className="h-full origin-left bg-gradient-to-r from-primary/30 via-primary to-primary/30"
              />
            </div>

            <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {STEPS.map((s, i) => (
                <motion.div
                  key={s.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.12 }}
                  className="relative flex flex-col items-center text-center"
                >
                  <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-orange-500 text-lg font-extrabold text-white shadow-lg shadow-primary/40 ring-4 ring-[#0f0a08]">
                    {i + 1}
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-white">{s.title}</h3>
                  <p className="mt-2 max-w-[200px] text-sm leading-relaxed text-white/60">{s.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="relative bg-[#0a0706] text-white">
        <div className="h-1 bg-gradient-to-r from-transparent via-primary to-transparent" />

        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-5 sm:px-8">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-orange-500">
                <Sparkles className="h-5 w-5 text-white" />
              </span>
              <span className="font-heading text-xl font-extrabold">ReserveBites</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
              India&apos;s partner platform for restaurants to grow online, reach new customers, and manage everything from one dashboard.
            </p>
            <div className="mt-6 flex gap-3">
              {SOCIAL_LINKS.map(({ Icon, label, href }) => (
                <a
                  key={label}
                  href={href}
                  aria-label={label}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition-all duration-300 ease hover:scale-110 hover:border-primary/50 hover:bg-primary/20 hover:text-white"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {Object.entries(FOOTER_LINKS).map(([heading, links]) => (
            <div key={heading}>
              <h4 className="text-sm font-bold uppercase tracking-wider text-orange-300">{heading}</h4>
              <ul className="mt-4 space-y-2.5">
                {links.map((link) => (
                  <li key={link}>
                    <span className="cursor-pointer text-sm text-white/55 transition-colors duration-300 ease hover:text-white">
                      {link}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 px-5 py-6 sm:px-8">
          <p className="mx-auto max-w-6xl text-center text-sm text-white/45 sm:text-left">
            © 2025 ReserveBites ·{' '}
            <a href="mailto:support@reservebites.com" className="transition-colors duration-300 ease hover:text-white">
              support@reservebites.com
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default RestaurantHome;
