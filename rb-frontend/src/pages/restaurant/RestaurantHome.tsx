import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  LogOut,
  Menu,
  PlusCircle,
  Sparkles,
  User,
  X,
} from 'lucide-react';

import PartnerBenefitsSection from '@/components/restaurant-auth/PartnerBenefitsSection';
import PartnerHeroSection from '@/components/restaurant-auth/PartnerHeroSection';
import PartnerHowItWorksSection from '@/components/restaurant-auth/PartnerHowItWorksSection';
import PartnerWhatYouGetSection from '@/components/restaurant-auth/PartnerWhatYouGetSection';
import PartnerLandingFooter from '@/components/restaurant-auth/PartnerLandingFooter';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { getRegistrationStatus, getOwnerApplications } from '@/services/ownerRegisterService';
import { getStoredPartnerApplication } from '@/utils/partnerApplicationStorage';
import { getActivePartnerDraft } from '@/utils/partnerDraftStorage';
import { cn } from '@/lib/utils';

const RestaurantHome = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hasApplication, setHasApplication] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [hasApprovedRestaurant, setHasApprovedRestaurant] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const { isAuthenticated, user, logout } = useAuth();
  const isOwnerSession = isAuthenticated && user?.role === 'restaurant_owner';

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
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 transition-all duration-300 ease',
          scrolled
            ? 'border-b border-orange-200/30 bg-white/90 shadow-sm backdrop-blur-xl'
            : 'border-b border-white/10 bg-[#0f0a08]/80 backdrop-blur-xl',
        )}
      >
        <div className="relative mx-auto flex items-center justify-between px-5 py-4 sm:px-8">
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

          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 md:flex">
            <Link
              to="/about"
              className={cn(
                'text-sm font-semibold transition-colors duration-300 ease hover:text-primary',
                navOnHero ? 'text-white/90 hover:text-orange-200' : 'text-foreground/80',
              )}
            >
              About Us
            </Link>
            <a
              href="#partner-with-us"
              className={cn(
                'text-sm font-semibold transition-colors duration-300 ease hover:text-primary',
                navOnHero ? 'text-white/90 hover:text-orange-200' : 'text-foreground/80',
              )}
            >
              Partner with us
            </a>
          </nav>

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
              <Link
                to="/about"
                onClick={() => setMenuOpen(false)}
                className={cn(
                  'rounded-full px-4 py-2.5 text-center text-sm font-semibold',
                  scrolled ? 'text-foreground' : 'text-white',
                )}
              >
                About Us
              </Link>
              <a
                href="#partner-with-us"
                onClick={() => setMenuOpen(false)}
                className={cn(
                  'rounded-full px-4 py-2.5 text-center text-sm font-semibold',
                  scrolled ? 'text-foreground' : 'text-white',
                )}
              >
                Partner with us
              </a>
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

      <PartnerHeroSection
        isOwnerSession={isOwnerSession}
        hasApprovedRestaurant={hasApprovedRestaurant}
        hasDraft={hasDraft}
        hasApplication={hasApplication}
      />

      <PartnerBenefitsSection />
      <PartnerHowItWorksSection />
      <PartnerWhatYouGetSection />

      <PartnerLandingFooter />
    </div>
  );
};

export default RestaurantHome;
