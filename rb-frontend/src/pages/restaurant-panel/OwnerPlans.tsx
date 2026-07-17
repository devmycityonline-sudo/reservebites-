import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Tag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { resumeCheckoutPath } from '@/lib/saasBillingUrls';
import { isPendingActivationWithPlan, needsPlanSelection } from '@/lib/saasBillingUtils';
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
  const maxOrders = plan.max_orders_per_month;
  return [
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
  const qc = useQueryClient();
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [coupon, setCoupon] = useState('');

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

  const applyCouponMutation = useMutation({
    mutationFn: (code: string) => saasBillingApi.redeemCoupon(restaurantId!, code),
    onSuccess: (offer) => {
      toast.success(`Coupon applied — ${offer.name}`);
      setCoupon('');
      qc.invalidateQueries({ queryKey: ['saas-plan-quotes', restaurantId] });
      qc.invalidateQueries({ queryKey: ['saas-preview', restaurantId] });
    },
    onError: (error: Error) => toast.error(error.message || 'Invalid coupon'),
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

  const trialDaysLeft =
    subQuery.data?.trial_days_remaining ?? subQuery.data?.access?.trial_days_remaining;
  const trialPeriodDays = subQuery.data?.access?.trial_period_days;
  const pendingNoPlan = subQuery.data ? needsPlanSelection(subQuery.data) : false;
  const pendingActivation =
    subQuery.data && isPendingActivationWithPlan(subQuery.data) && subQuery.data.plan_detail;
  const resumeCheckout = subQuery.data ? resumeCheckoutPath(subQuery.data) : null;

  const autoOffers = quotesQuery.data?.auto_offers ?? [];
  const redeemedCoupons = quotesQuery.data?.redeemed_coupons ?? [];
  const branchCount = quotesQuery.data?.branch_count ?? 1;

  return (
    <OwnerPanelLayout>
      <div className="space-y-6 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Billing</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Choose your plan</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-500">
              Prices are per branch{branchCount > 1 ? ` · ${branchCount} branches on your account` : ''}.
              Active offers are applied automatically below.
            </p>
          </div>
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

        {autoOffers.length > 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <Tag className="h-4 w-4" />
              Active promotions
            </p>
            <ul className="mt-2 space-y-1 text-sm text-emerald-800">
              {autoOffers.map((offer) => (
                <li key={offer.id}>• {offer.label}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {redeemedCoupons.length > 0 ? (
          <div className="rounded-2xl border border-orange-200 bg-orange-50/80 px-4 py-3 text-sm text-orange-950">
            <p className="font-semibold">Your applied coupons</p>
            <ul className="mt-1 space-y-0.5">
              {redeemedCoupons.map((row) => (
                <li key={row.offer_id}>
                  {row.label}
                  {row.coupon_code ? ` (code: ${row.coupon_code})` : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-semibold text-slate-900">Have a coupon code?</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Apply it here before checkout — discounted prices update on the cards below.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              className="rounded-xl"
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
              placeholder="Enter coupon code"
            />
            <Button
              type="button"
              variant="outline"
              className="rounded-xl shrink-0"
              disabled={!coupon.trim() || applyCouponMutation.isPending || !restaurantId}
              onClick={() => applyCouponMutation.mutate(coupon.trim())}
            >
              {applyCouponMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Apply coupon
            </Button>
          </div>
        </div>

        {subQuery.data?.status === 'trial' && trialDaysLeft != null ? (
          <div className="rounded-2xl border border-orange-100 bg-orange-50/70 px-4 py-3 text-sm text-orange-950">
            {trialPeriodDays != null ? (
              <>
                You&apos;re on a <strong>{trialPeriodDays}-day free trial</strong>
                {' — '}
              </>
            ) : null}
            {trialDaysLeft} day{trialDaysLeft === 1 ? '' : 's'} left. Browse freely — no charge
            until you activate a plan.
          </div>
        ) : null}

        {pendingNoPlan ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p>
              <strong>Pick a plan to start taking orders.</strong> Live Orders, POS, and KDS unlock
              once you choose a subscription plan below.
            </p>
          </div>
        ) : null}

        {pendingActivation ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p>
              <strong>{subQuery.data!.plan_detail!.name}</strong> plan selected — complete payment
              to activate ({subQuery.data!.billing_cycle === 'annual' ? 'yearly' : 'monthly'}).
            </p>
            {resumeCheckout ? (
              <Button asChild size="sm" className="rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to={resumeCheckout}>Resume checkout</Link>
              </Button>
            ) : null}
          </div>
        ) : null}

        {subQuery.data?.status === 'active' && subQuery.data.plan_detail ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            You&apos;re on <strong>{subQuery.data.plan_detail.name}</strong> (
            {subQuery.data.billing_cycle === 'annual' ? 'yearly' : 'monthly'}).
            Choose another plan below to upgrade or change.
          </div>
        ) : null}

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
                    <ul className="mt-2 space-y-0.5 text-xs font-medium text-emerald-700">
                      {quote.offer_labels.map((label) => (
                        <li key={label}>• {label}</li>
                      ))}
                    </ul>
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
                    <div className="mt-5 w-full rounded-xl border border-amber-200 bg-amber-50 py-3 text-center text-sm font-semibold text-amber-900">
                      Selected — awaiting activation
                    </div>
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

        <p className="text-center text-sm text-slate-500">
          Need extra devices?{' '}
          <Link
            to="/restaurant-panel/billing/addons"
            className="font-medium text-orange-600 hover:underline"
          >
            Set add-ons per branch
          </Link>{' '}
          anytime.
        </p>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerPlans;
