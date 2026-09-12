import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { cn } from '@/lib/utils';
import { saasBillingApi, type SubscriptionPlan } from '@/services/saasBillingApi';

const formatMoney = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

function savingsPercent(plan: SubscriptionPlan) {
  const monthlyYear = Number(plan.price_monthly_per_branch) * 12;
  const annual = Number(plan.price_annual_per_branch);
  if (monthlyYear <= 0 || annual <= 0 || annual >= monthlyYear) return 0;
  return Math.round(((monthlyYear - annual) / monthlyYear) * 100);
}

function includedLines(plan: SubscriptionPlan) {
  const pos = Number(plan.included_pos ?? 0);
  const kds = Number(plan.included_kds ?? 0);
  const kiosk = Number(plan.included_kiosk ?? 0);
  const branches = Number(plan.included_branches ?? 1);
  const captain = Number(plan.included_captain_app ?? 0);
  const maxOrders = plan.max_orders_per_month;
  return [
    `${branches} branch${branches === 1 ? '' : 'es'} included · extra outlets billed per branch`,
    captain > 0 ? 'Captain App included per branch' : 'Captain App available as a branch add-on',
    `${pos} POS and ${kds} KDS per branch included`,
    `${kiosk} kiosk per branch included`,
    maxOrders != null && maxOrders > 0
      ? `Up to ${Number(maxOrders).toLocaleString('en-IN')} orders / month`
      : 'Unlimited orders per month',
  ];
}

const OwnerPlans = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const navigate = useNavigate();
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');

  const plansQuery = useQuery({
    queryKey: ['saas-plans'],
    queryFn: () => saasBillingApi.listPlans(),
  });
  const quotesQuery = useQuery({
    queryKey: ['saas-plan-quotes', restaurantId, cycle],
    queryFn: () => saasBillingApi.planQuotes(restaurantId!, cycle),
    enabled: !!restaurantId,
  });
  const subQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: !!restaurantId,
  });

  const plans = plansQuery.data ?? [];
  const quoteByPlanId = useMemo(() => {
    const map = new Map<number, (typeof quotesQuery.data)['quotes'][number]>();
    for (const q of quotesQuery.data?.quotes ?? []) map.set(q.plan_id, q);
    return map;
  }, [quotesQuery.data]);

  const recommendedId = useMemo(() => {
    const growth = plans.find((p) => p.tier === 'growth');
    return growth?.id ?? plans[1]?.id ?? plans[0]?.id ?? null;
  }, [plans]);

  const branchCount = quotesQuery.data?.branch_count ?? 1;

  return (
    <OwnerPanelLayout>
      <div className="space-y-4 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Choose your plan</h1>
            <p className="mt-1 text-sm text-slate-500">
              Per branch{branchCount > 1 ? ` · ${branchCount} branches` : ''}. Offers apply on the
              cards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-xl border-orange-200 bg-white text-orange-600">
              <Link to="/restaurant-panel/billing/addons">Use add-ons only</Link>
            </Button>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                className={cn(
                  'rounded-lg px-4 py-2 text-sm font-medium',
                  cycle === 'monthly' ? 'bg-orange-500 text-white' : 'text-slate-600',
                )}
                onClick={() => setCycle('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                className={cn(
                  'rounded-lg px-4 py-2 text-sm font-medium',
                  cycle === 'annual' ? 'bg-orange-500 text-white' : 'text-slate-600',
                )}
                onClick={() => setCycle('annual')}
              >
                Annual
              </button>
            </div>
          </div>
        </div>

        {plansQuery.isLoading || quotesQuery.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const quote = quoteByPlanId.get(plan.id);
              const listPrice =
                cycle === 'annual' ? plan.price_annual_per_branch : plan.price_monthly_per_branch;
              const displayPrice = quote?.has_discount
                ? quote.unit_price_after_discount
                : listPrice;
              const pct = savingsPercent(plan);
              const popular = plan.id === recommendedId;
              const isCurrentPlan =
                subQuery.data?.plan === plan.id &&
                (subQuery.data.status === 'active' ||
                  subQuery.data.status === 'pending_activation');
              const isActivePlan = isCurrentPlan && subQuery.data?.status === 'active';
              const isPendingPlan =
                isCurrentPlan && subQuery.data?.status === 'pending_activation';
              const checkoutPath = `/restaurant-panel/billing/checkout?planId=${plan.id}&cycle=${cycle}`;
              return (
                <div
                  key={plan.id}
                  className={cn(
                    'relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm',
                    popular ? 'border-orange-400 ring-2 ring-orange-200' : 'border-slate-100',
                  )}
                >
                  {popular ? (
                    <span className="absolute -top-2.5 left-5 rounded-full bg-orange-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      Most popular
                    </span>
                  ) : null}
                  {quote?.has_discount ? (
                    <span className="absolute -top-2.5 right-5 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      Offer applied
                    </span>
                  ) : null}
                  <div className="flex items-start justify-between gap-2 pt-1">
                    <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                    {cycle === 'annual' && pct > 0 ? (
                      <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                        Save {pct}%
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{plan.description}</p>
                  <div className="mt-4">
                    {quote?.has_discount ? (
                      <p className="text-sm text-slate-400 line-through">{formatMoney(listPrice)}</p>
                    ) : null}
                    <p className="text-3xl font-bold text-slate-900">
                      {formatMoney(displayPrice)}
                      <span className="ml-1 text-sm font-medium text-slate-500">
                        / branch / {cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </p>
                  </div>
                  {quote?.offer_labels?.length ? (
                    <p className="mt-2 text-xs font-medium text-emerald-700">
                      {quote.offer_labels[0]}
                      {quote.offer_labels.length > 1
                        ? ` · +${quote.offer_labels.length - 1} more`
                        : ''}
                    </p>
                  ) : null}
                  <ul className="mt-4 flex-1 space-y-1.5 text-sm text-slate-600">
                    {includedLines(plan).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {isActivePlan ? (
                    <div className="mt-5 w-full rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-center text-sm font-semibold text-emerald-800">
                      Current plan
                    </div>
                  ) : isPendingPlan ? (
                    <Button
                      className="mt-5 w-full rounded-xl bg-orange-500 hover:bg-orange-600"
                      onClick={() => navigate(checkoutPath)}
                    >
                      Resume checkout
                    </Button>
                  ) : (
                    <Button
                      className={cn(
                        'mt-5 w-full rounded-xl',
                        popular
                          ? 'bg-orange-500 hover:bg-orange-600'
                          : 'bg-slate-900 hover:bg-slate-800',
                      )}
                      onClick={() => navigate(checkoutPath)}
                    >
                      Choose {plan.name}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerPlans;
