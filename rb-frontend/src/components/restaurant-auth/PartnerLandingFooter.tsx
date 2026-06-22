import { Facebook, Instagram, Linkedin, Sparkles, Twitter } from 'lucide-react';

import { PARTNER_RADIUS } from '@/components/restaurant-auth/partnerLandingTheme';
import { cn } from '@/lib/utils';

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

const PartnerLandingFooter = () => (
  <footer className="relative bg-[#0a0706] text-white">
    {/* Brand gradient glow at top edge */}
    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-500/80 to-transparent" />
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-orange-500/[0.12] to-transparent"
      aria-hidden
    />

    <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-5 sm:px-8">
      <div className="lg:col-span-2">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex h-10 w-10 items-center justify-center bg-gradient-to-br from-primary to-orange-500 shadow-[0_0_20px_rgba(249,115,22,0.3)]',
              PARTNER_RADIUS,
            )}
          >
            <Sparkles className="h-5 w-5 text-white" />
          </span>
          <span className="font-heading text-xl font-extrabold tracking-tight">ReserveBites</span>
        </div>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
          India&apos;s partner platform for restaurants to grow online, reach new customers, and manage
          everything from one dashboard.
        </p>
        <div className="mt-6 flex gap-3">
          {SOCIAL_LINKS.map(({ Icon, label, href }) => (
            <a
              key={label}
              href={href}
              aria-label={label}
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-white/65 transition-all duration-300 ease',
                'hover:scale-105 hover:border-orange-400/50 hover:bg-orange-500/15 hover:text-white hover:shadow-[0_0_20px_rgba(249,115,22,0.35)]',
              )}
            >
              <Icon className="h-4 w-4" />
            </a>
          ))}
        </div>
      </div>

      {Object.entries(FOOTER_LINKS).map(([heading, links]) => (
        <div key={heading}>
          <h4 className="text-sm font-bold uppercase tracking-wider text-orange-300/90">{heading}</h4>
          <ul className="mt-4 space-y-2.5">
            {links.map((link) => (
              <li key={link}>
                <span
                  className={cn(
                    'cursor-pointer text-sm text-white/55 transition-all duration-300 ease',
                    'hover:text-orange-300 hover:underline hover:underline-offset-4',
                  )}
                >
                  {link}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>

    <div className="relative border-t border-white/8 px-5 py-6 sm:px-8">
      <p className="mx-auto max-w-6xl text-center text-sm text-white/45 sm:text-left">
        © 2025 ReserveBites ·{' '}
        <a
          href="mailto:support@reservebites.com"
          className="transition-colors duration-300 ease hover:text-orange-300 hover:underline hover:underline-offset-2"
        >
          support@reservebites.com
        </a>
      </p>
    </div>
  </footer>
);

export default PartnerLandingFooter;
