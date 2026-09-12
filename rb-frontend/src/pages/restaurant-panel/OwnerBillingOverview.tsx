import { useMemo } from 'react';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  History,
  Loader2,
  Monitor,
  Package,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import PremiumListingSection from '@/components/restaurant-panel/PremiumListingSection';
import SubscriptionStatusBadge from '@/components/restaurant-panel/SubscriptionStatusBadge';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { cn } from '@/lib/utils';
import { saasBillingApi } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

function formatBillingDate(value: string | null | undefined) {
  if (!value) return null;
  try {
    return format(new Date(value), 'd MMM yyyy');
  } catch {
    return null;
  }
}

type FlowCardProps = {
  step: number;
  title: string;
  description: string;
  to: string;
  icon: typeof BadgeCheck;
  accent: string;
  stats: { label: string; value: string }[];
  cta: string;
};

const FlowCard = ({ step, title, description, to, icon: Icon, accent, stats, cta }: FlowCardProps) => (
  <Link
    to={to}
    className="group flex flex-col rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm transition hover:border-orange-200 hover:shadow-md"
  >
    <div className="flex items-center gap-2.5">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
        {step}
      </span>
      <div className={cn('flex h-8 w-8 items-center justify-center rounded-lg', accent)}>
        <Icon className="h-4 w-4" />
      </div>
      <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{title}</h2>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-orange-500" />
    </div>
    <p className="mt-2 line-clamp-2 text-xs text-slate-500">{description}</p>
    <dl className="mt-2 space-y-1">
      {stats.map((stat) => (
        <div key={stat.label} className="flex items-center justify-between gap-2 text-xs">
          <dt className="text-slate-400">{stat.label}</dt>
          <dd className="truncate font-semibold text-slate-800">{stat.value}</dd>
        </div>
      ))}
    </dl>
    <span className="mt-2 text-xs font-semibold text-orange-600">{cta} →</span>
  </Link>
);

const OwnerBillingOverview = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const activeBranch = owner?.activeBranch ?? null;

  const subQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: !!restaurantId,
  });
  const addonsQuery = useQuery({
    queryKey: ['saas-branch-addons', restaurantId],
    queryFn: () => saasBillingApi.listBranchAddons(restaurantId!),
    enabled: !!restaurantId,
  });
  const devicesQuery = useQuery({
    queryKey: ['device-usage', restaurantId],
    queryFn: () => saasBillingApi.getDeviceUsage(restaurantId!),
    enabled: !!restaurantId,
  });
  const invoicesQuery = useQuery({
    queryKey: ['saas-invoices', restaurantId],
    queryFn: () => saasBillingApi.listInvoices(restaurantId!),
    enabled: !!restaurantId,
  });

  const loading =
    subQuery.isLoading || addonsQuery.isLoading || devicesQuery.isLoading || invoicesQuery.isLoading;

  const sub = subQuery.data;
  const isAddonsOnly = Boolean(sub?.status === 'active' && !sub.plan_detail);
  const renewDate = formatBillingDate(sub?.next_billing_date || sub?.current_period_end);
  const latestInvoice = invoicesQuery.data?.[0] ?? null;

  const activeAddonRows = useMemo(
    () => (addonsQuery.data ?? []).filter((row) => row.is_active && row.quantity > 0),
    [addonsQuery.data],
  );
  const branchAddonCount = useMemo(() => {
    const ids = new Set(activeAddonRows.map((row) => row.branch));
    return ids.size;
  }, [activeAddonRows]);
  const totalAddonUnits = useMemo(
    () => activeAddonRows.reduce((sum, row) => sum + row.quantity, 0),
    [activeAddonRows],
  );

  const deviceTotals = useMemo(() => {
    const rows = devicesQuery.data ?? [];
    const branchRows = activeBranch
      ? rows.filter((row) => row.branch_id === activeBranch.id)
      : rows;
    const source = branchRows.length ? branchRows : rows;
    return source.reduce(
      (acc, row) => {
        acc.posInUse += row.pos.in_use;
        acc.posCap += row.pos.capacity;
        acc.kdsInUse += row.kds.in_use;
        acc.kdsCap += row.kds.capacity;
        acc.kioskInUse += row.kiosk.in_use;
        acc.kioskCap += row.kiosk.capacity;
        return acc;
      },
      { posInUse: 0, posCap: 0, kdsInUse: 0, kdsCap: 0, kioskInUse: 0, kioskCap: 0 },
    );
  }, [devicesQuery.data, activeBranch]);

  const devicesInUse =
    deviceTotals.posInUse + deviceTotals.kdsInUse + deviceTotals.kioskInUse;
  const devicesCapacity =
    deviceTotals.posCap + deviceTotals.kdsCap + deviceTotals.kioskCap;

  const paidInvoices = (invoicesQuery.data ?? []).filter((inv) => inv.status === 'paid').length;

  const planLabel = sub?.plan_detail?.name
    ?? (isAddonsOnly ? 'Add-ons only' : sub?.status === 'trial' ? 'Free trial' : 'No plan yet');

  const flowCards: FlowCardProps[] = [
    {
      step: 1,
      title: 'Plans',
      description: 'Pick a base plan — or stay on add-ons only.',
      to: '/restaurant-panel/billing/plans',
      icon: BadgeCheck,
      accent: 'bg-orange-50 text-orange-600',
      stats: [
        { label: 'Current', value: planLabel },
        {
          label: 'Cycle',
          value:
            sub?.billing_cycle === 'annual'
              ? 'Yearly'
              : sub?.billing_cycle === 'monthly'
                ? 'Monthly'
                : '—',
        },
      ],
      cta: 'View plans',
    },
    {
      step: 2,
      title: 'Branch add-ons',
      description: 'Add POS, KDS, kiosk, and more per branch.',
      to: '/restaurant-panel/billing/addons',
      icon: Package,
      accent: 'bg-sky-50 text-sky-600',
      stats: [
        {
          label: 'Branches',
          value: branchAddonCount ? `${branchAddonCount} with add-ons` : 'None yet',
        },
        {
          label: 'Units',
          value: totalAddonUnits ? `${totalAddonUnits} active` : '0 active',
        },
      ],
      cta: 'Manage add-ons',
    },
    {
      step: 3,
      title: 'Active devices',
      description: 'See which POS / KDS / kiosk slots are in use.',
      to: '/restaurant-panel/billing/devices',
      icon: Monitor,
      accent: 'bg-violet-50 text-violet-600',
      stats: [
        {
          label: activeBranch ? activeBranch.name : 'All branches',
          value: devicesCapacity
            ? `${devicesInUse} / ${devicesCapacity} in use`
            : 'No slots yet',
        },
        {
          label: 'Breakdown',
          value: `POS ${deviceTotals.posInUse} · KDS ${deviceTotals.kdsInUse} · Kiosk ${deviceTotals.kioskInUse}`,
        },
      ],
      cta: 'View devices',
    },
    {
      step: 4,
      title: 'Billing history',
      description: 'Invoices, payments, and downloadable PDFs.',
      to: '/restaurant-panel/billing/history',
      icon: History,
      accent: 'bg-emerald-50 text-emerald-600',
      stats: [
        {
          label: 'Latest',
          value: latestInvoice ? money(latestInvoice.grand_total) : 'No invoices',
        },
        {
          label: 'Paid',
          value: paidInvoices ? `${paidInvoices} invoice${paidInvoices === 1 ? '' : 's'}` : 'None yet',
        },
      ],
      cta: 'Open history',
    },
  ];

  return (
    <OwnerPanelLayout>
      <div className="space-y-4 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Plans & Billing</h1>
            <p className="text-sm text-slate-500">Plan → add-ons → devices → invoices</p>
          </div>
          <Button asChild size="sm" variant="outline" className="rounded-lg">
            <Link to="/restaurant-panel/account?tab=subscription">
              <CreditCard className="mr-1.5 h-3.5 w-3.5" />
              Subscription
            </Link>
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
          </div>
        ) : (
          <>
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-orange-500" />
                  <h2 className="font-bold text-slate-900">{planLabel}</h2>
                  {sub ? (
                    <SubscriptionStatusBadge
                      status={sub.status}
                      cancelAtPeriodEnd={sub.cancel_at_period_end}
                    />
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isAddonsOnly
                    ? 'Billed for branch add-ons only'
                    : sub?.status === 'trial'
                      ? `${sub.trial_days_remaining ?? '—'}d trial left`
                      : renewDate
                        ? `Renews ${renewDate}`
                        : 'Manage billing below'}
                </p>
              </div>
              <div className="flex gap-4 text-right">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Period</p>
                  <p className="text-sm font-bold text-slate-900">
                    {latestInvoice ? money(latestInvoice.grand_total) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Devices</p>
                  <p className="text-sm font-bold text-slate-900">
                    {devicesCapacity ? `${devicesInUse}/${devicesCapacity}` : '0'}
                  </p>
                </div>
              </div>
            </section>

            {restaurantId ? <PremiumListingSection restaurantId={restaurantId} /> : null}

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {flowCards.map((card) => (
                <FlowCard key={card.to} {...card} />
              ))}
            </section>
          </>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBillingOverview;
