import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

import {
  HOW_IT_WORKS,
  PARTNER_BENEFITS,
  PARTNER_HERO_ICONS,
  PARTNER_STATS,
  TRUST_BADGES,
} from '@/constants/restaurantAuthAssets';

const PartnerLandingSections = () => (
  <>
    <section className="relative flex min-h-[80vh] w-full items-end overflow-hidden bg-gradient-to-br from-[#1a1008] via-[#2d1810] to-[#0f0f0f]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -left-16 bottom-20 h-64 w-64 rounded-full bg-orange-500/10 blur-3xl" />
        <div className="absolute right-1/4 top-1/3 flex gap-6 opacity-20">
          {PARTNER_HERO_ICONS.map((Icon, i) => (
            <Icon key={i} className="h-16 w-16 text-orange-300 sm:h-24 sm:w-24" strokeWidth={1.25} />
          ))}
        </div>
      </div>

      <div className="relative z-10 w-full px-5 pb-14 pt-28 sm:px-8 sm:pb-20 lg:px-12 lg:pb-24">
        <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
          Now onboarding restaurants across India
        </span>
        <h1 className="font-heading text-4xl font-bold leading-[1.1] text-white sm:text-5xl lg:text-6xl">
          Grow your restaurant
          <br />
          <span className="text-primary">with ReserveBites</span>
        </h1>
        <p className="mt-5 text-base leading-relaxed text-white/80 sm:text-lg lg:w-2/3">
          Join 10,000+ partner restaurants. Reach new customers, manage everything from one dashboard,
          and start earning — with zero setup fees.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/restaurant/register/apply"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-xl shadow-primary/40 transition-all hover:bg-primary/90"
          >
            Register your restaurant
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/restaurant/login"
            className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
          >
            Already a partner? Login
          </Link>
        </div>
      </div>
    </section>

    <section className="w-full border-b border-border bg-white">
      <div className="grid w-full grid-cols-2 divide-x divide-border sm:grid-cols-4">
        {PARTNER_STATS.map((stat) => (
          <div key={stat.label} className="px-4 py-8 text-center sm:py-10">
            <p className="font-heading text-2xl font-bold text-primary sm:text-3xl">{stat.value}</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>

    <section className="w-full border-b border-border bg-muted/40">
      <div className="flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-4 sm:px-8 lg:px-12">
        {TRUST_BADGES.map((badge) => (
          <span key={badge} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
            {badge}
          </span>
        ))}
      </div>
    </section>

    <section className="w-full bg-white px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="mb-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Why partner with us</p>
        <h2 className="mt-2 font-heading text-3xl font-bold text-foreground sm:text-4xl">
          Everything you need to scale
        </h2>
      </div>
      <div className="grid w-full gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {PARTNER_BENEFITS.map((benefit) => (
          <div
            key={benefit.title}
            className="group overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
          >
            <div className={`relative flex h-36 items-center justify-center bg-gradient-to-br ${benefit.gradient}`}>
              <benefit.Icon className="h-14 w-14 text-white/90 transition-transform duration-500 group-hover:scale-110" strokeWidth={1.5} />
            </div>
            <div className="p-5">
              <p className="font-semibold text-foreground">{benefit.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{benefit.description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>

    <section className="w-full bg-[#0f0f0f] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Simple process</p>
          <h2 className="mt-2 font-heading text-3xl font-bold text-white sm:text-4xl">How it works</h2>
        </div>
        <Link
          to="/restaurant/register/apply"
          className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          Start application <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid w-full gap-6 sm:grid-cols-3">
        {HOW_IT_WORKS.map((item) => (
          <div
            key={item.step}
            className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm"
          >
            <p className="font-heading text-4xl font-bold text-primary/40">{item.step}</p>
            <p className="mt-3 font-semibold text-white">{item.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/60">{item.desc}</p>
          </div>
        ))}
      </div>
    </section>
  </>
);

export default PartnerLandingSections;
