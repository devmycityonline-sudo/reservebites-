import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { ACTIVATION_CANCELLED } from '@/lib/saasBillingUrls';
import { openRazorpayCheckout, type RazorpaySuccessResponse } from '@/lib/razorpayCheckout';
import { saasBillingApi } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const OwnerBillingCheckout = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const addonsOnly = params.get('addonsOnly') === '1';
  const planId = Number(params.get('planId') || 0);
  const cycle = (params.get('cycle') === 'annual' ? 'annual' : 'monthly') as
    | 'monthly'
    | 'annual';
  const isReactivate = params.get('reactivate') === '1';

  const [couponOpen, setCouponOpen] = useState(false);
  const [coupon, setCoupon] = useState('');
  const [couponApplied, setCouponApplied] = useState(0);

  const plansQuery = useQuery({
    queryKey: ['saas-plans'],
    queryFn: () => saasBillingApi.listPlans(),
    enabled: !addonsOnly,
  });
  const previewQuery = useQuery({
    queryKey: ['saas-preview', restaurantId, planId, cycle, couponApplied, addonsOnly],
    queryFn: () =>
      saasBillingApi.preview(restaurantId!, {
        billing_cycle: cycle,
        ...(addonsOnly ? { addons_only: true } : { plan_id: planId }),
      }),
    enabled: !!restaurantId && (addonsOnly || planId > 0),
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
  const trialConfigQuery = useQuery({
    queryKey: ['saas-trial-config'],
    queryFn: () => saasBillingApi.getTrialConfig(),
    staleTime: 60_000,
  });

  const plan = useMemo(
    () => (plansQuery.data ?? []).find((p) => p.id === planId) ?? null,
    [plansQuery.data, planId],
  );

  const preview = previewQuery.data;
  const planLines = (preview?.line_items ?? []).filter((li) => li.item_type === 'plan');
  const addonLines = (preview?.line_items ?? []).filter((li) => li.item_type !== 'plan');

  const planSummary = useMemo(() => {
    if (!planLines.length) return null;
    const branchCount = planLines.length;
    const total = planLines.reduce((s, li) => s + Number(li.line_total || 0), 0);
    const unit = planLines[0]?.unit_price;
    const name = plan?.name || 'Plan';
    return {
      label:
        branchCount === 1
          ? `${name} · ${cycle === 'annual' ? 'yearly' : 'monthly'} (1 branch)`
          : `${name} · ${cycle === 'annual' ? 'yearly' : 'monthly'} × ${branchCount} branches`,
      unitNote: unit
        ? `${money(unit)} / branch / ${cycle === 'annual' ? 'year' : 'month'}`
        : null,
      total,
      branchCount,
    };
  }, [planLines, plan?.name, cycle]);

  const periodDays =
    subQuery.data?.access?.trial_period_days ?? trialConfigQuery.data?.trial_period_days;
  const daysLeft =
    subQuery.data?.trial_days_remaining ?? subQuery.data?.access?.trial_days_remaining;
  const onTrial = subQuery.data?.status === 'trial';

  const applyCouponMutation = useMutation({
    mutationFn: (code: string) => saasBillingApi.redeemCoupon(restaurantId!, code),
    onSuccess: () => {
      toast.success('Coupon applied — totals updated');
      setCoupon('');
      setCouponApplied((n) => n + 1);
      qc.invalidateQueries({ queryKey: ['saas-plan-quotes', restaurantId] });
      qc.invalidateQueries({ queryKey: ['saas-preview', restaurantId] });
    },
    onError: (error: Error) => toast.error(error.message || 'Invalid coupon'),
  });

  const redeemedCoupons = quotesQuery.data?.redeemed_coupons ?? [];

  const activateMutation = useMutation({
    mutationFn: async () => {
      if (!restaurantId) throw new Error('Missing restaurant');
      if (!addonsOnly && !planId) throw new Error('Missing plan');

      const activation = addonsOnly
        ? await saasBillingApi.activateAddonsOnly(restaurantId, {
            billing_cycle: cycle,
            coupon_code: coupon.trim() || undefined,
          })
        : await saasBillingApi.activate(restaurantId, {
            plan_id: planId,
            billing_cycle: cycle,
            coupon_code: coupon.trim() || undefined,
          });

      const mandate = activation.mandate_order;
      const key = activation.razorpay_key_id;
      let paymentId: string | undefined;
      let orderId: string | undefined;
      let paymentSignature: string | undefined;

      if (activation.manual_offline_billing || activation.free_activation) {
        await saasBillingApi.confirmActivation(restaurantId, {});
        return activation;
      }

      if (!key || !mandate?.id) {
        throw new Error('Payment checkout is not available. Contact support.');
      }

      if (key && mandate?.id) {
        const chargeLabel = money(
          (mandate.amount ?? 0) / 100 || preview?.grand_total || 0,
        );
        const prefill = activation.checkout_prefill;
        await new Promise<void>((resolve, reject) => {
          void openRazorpayCheckout({
            key,
            amount: mandate.amount ?? 100,
            currency: mandate.currency || 'INR',
            name: 'ReserveBites',
            description: addonsOnly
              ? `Add-ons first cycle — ${chargeLabel}`
              : `First billing cycle — ${chargeLabel} (plan, add-ons & GST)`,
            order_id: mandate.id,
            prefill: prefill
              ? {
                  name: prefill.name || undefined,
                  email: prefill.email || undefined,
                  contact: prefill.contact || undefined,
                }
              : undefined,
            theme: { color: '#ea580c' },
            handler: (response: RazorpaySuccessResponse) => {
              paymentId = response.razorpay_payment_id;
              orderId = response.razorpay_order_id;
              paymentSignature = response.razorpay_signature;
              resolve();
            },
            modal: {
              ondismiss: () => {
                void (async () => {
                  try {
                    await saasBillingApi.abandonActivation(restaurantId);
                    qc.invalidateQueries({ queryKey: ['saas-subscription', restaurantId] });
                  } catch {
                    /* best-effort revert */
                  }
                  reject(new Error(ACTIVATION_CANCELLED));
                })();
              },
            },
          }).catch(reject);
        });
      }

      await saasBillingApi.confirmActivation(restaurantId, {
        razorpay_payment_id: paymentId,
        razorpay_order_id: orderId,
        razorpay_signature: paymentSignature,
      });
      return activation;
    },
    onSuccess: () => {
      toast.success(
        addonsOnly
          ? 'Add-ons activated'
          : isReactivate
            ? 'Subscription reactivated'
            : 'Subscription activated',
      );
      qc.invalidateQueries({ queryKey: ['saas-subscription', restaurantId] });
      navigate('/restaurant-panel/account?tab=subscription');
    },
    onError: (e: Error) => {
      if (e.message === ACTIVATION_CANCELLED) {
        toast.info('Activation cancelled — you can try again anytime');
        return;
      }
      toast.error(e.message || 'Could not activate');
    },
  });

  if (!addonsOnly && !planId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">Pick a plan first, or checkout with add-ons only.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to="/restaurant-panel/billing/plans">View plans</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl">
              <Link to="/restaurant-panel/billing/addons">Add-ons only</Link>
            </Button>
          </div>
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="w-full space-y-5 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Checkout</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {addonsOnly
                ? 'Pay for add-ons'
                : isReactivate
                  ? 'Reactivate your subscription'
                  : 'Confirm what you\'ll pay'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {addonsOnly ? (
                <>
                  No base plan · {cycle === 'annual' ? 'yearly' : 'monthly'} add-on billing
                </>
              ) : plan ? (
                <>
                  <strong>{plan.name}</strong> · {cycle === 'annual' ? 'yearly' : 'monthly'} billing
                  {isReactivate ? ' — same plan as before' : ''}
                </>
              ) : (
                'Loading plan…'
              )}
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-xl">
            <Link to={addonsOnly ? '/restaurant-panel/billing/addons' : '/restaurant-panel/billing/plans'}>
              {addonsOnly ? 'Back to add-ons' : 'Back to plans'}
            </Link>
          </Button>
        </div>

        {onTrial && periodDays != null && !addonsOnly ? (
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-950">
            You&apos;re on a <strong>{periodDays}-day free trial</strong>
            {daysLeft != null ? ` (${daysLeft} day${daysLeft === 1 ? '' : 's'} left)` : ''}. Activating
            starts paid billing for this plan.
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
            {previewQuery.isLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : (
              <div className="space-y-5 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {addonsOnly ? 'Base plan' : 'Base plan'}
                  </p>
                  {addonsOnly ? (
                    <p className="mt-2 text-slate-500">None — add-ons only checkout</p>
                  ) : planSummary ? (
                    <div className="mt-2 flex justify-between gap-3">
                      <div>
                        <p className="text-slate-800">{planSummary.label}</p>
                        {planSummary.unitNote ? (
                          <p className="text-xs text-slate-400">{planSummary.unitNote}</p>
                        ) : null}
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {money(planSummary.total)}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-2 text-slate-500">No plan lines yet.</p>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {addonsOnly ? 'Selected add-ons' : 'Branch extras'}
                  </p>
                  {addonLines.length ? (
                    <ul className="mt-2 space-y-2">
                      {addonLines.map((li, i) => (
                        <li key={`a-${i}`} className="flex justify-between gap-3">
                          <span className="text-slate-700">{li.description}</span>
                          <span className="shrink-0 font-medium tabular-nums">
                            {money(li.line_total)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-slate-500">
                      No add-ons selected yet.{' '}
                      <Link
                        to="/restaurant-panel/billing/addons"
                        className="text-orange-600 hover:underline"
                      >
                        Choose add-ons
                      </Link>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-slate-100 pt-4">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{money(preview?.subtotal ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="tabular-nums">−{money(preview?.discount_total ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST{preview?.gst_percent ? ` (${preview.gst_percent}%)` : ''}</span>
                    <span className="tabular-nums">{money(preview?.gst_amount ?? 0)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-50 pt-3 text-lg font-bold text-slate-900">
                    <span>Due today</span>
                    <span className="tabular-nums text-orange-600">
                      {money(preview?.grand_total ?? 0)}
                    </span>
                  </div>
                  <p className="pt-1 text-xs text-slate-400">
                    {addonsOnly
                      ? 'Full first-cycle add-on total charged at activation. Change quantities anytime from Add-ons.'
                      : 'Full first-cycle total charged at activation. The same amount recurs each billing cycle unless you change plan or add-ons.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-slate-900">
                {addonsOnly
                  ? 'Ready to pay for add-ons?'
                  : isReactivate
                    ? 'Ready to reactivate?'
                    : 'Ready to activate?'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {addonsOnly
                  ? Number(preview?.grand_total ?? 0) <= 0
                    ? 'No payment due today — enable paid add-ons or confirm free activation.'
                    : `You will pay ${money(preview?.grand_total ?? 0)} today for your selected add-ons (incl. GST).`
                  : isReactivate
                    ? 'Authorize payment again to resume billing on your current plan.'
                    : Number(preview?.grand_total ?? 0) <= 0
                      ? 'No payment due today — your offers cover this billing cycle.'
                      : `You will pay ${money(preview?.grand_total ?? 0)} today for your first billing cycle (plan, add-ons & GST). Renewals are charged automatically each cycle.`}
              </p>

              <button
                type="button"
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:underline"
                onClick={() => setCouponOpen((o) => !o)}
              >
                Have a coupon code?
                <ChevronDown className={`h-4 w-4 transition ${couponOpen ? 'rotate-180' : ''}`} />
              </button>
              {couponOpen ? (
                <div className="mt-2 space-y-2">
                  <Input
                    className="rounded-xl"
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value)}
                    placeholder="Enter code"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-xl"
                    disabled={!coupon.trim() || applyCouponMutation.isPending}
                    onClick={() => applyCouponMutation.mutate(coupon.trim())}
                  >
                    {applyCouponMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Apply coupon
                  </Button>
                </div>
              ) : null}

              {redeemedCoupons.length > 0 ? (
                <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {redeemedCoupons.map((row) => (
                    <p key={row.offer_id}>{row.label}</p>
                  ))}
                </div>
              ) : null}

              <Button
                className="mt-4 w-full rounded-xl bg-orange-500 py-6 text-base hover:bg-orange-600"
                disabled={
                  !restaurantId ||
                  activateMutation.isPending ||
                  previewQuery.isLoading ||
                  (addonsOnly && addonLines.length === 0)
                }
                onClick={() => activateMutation.mutate()}
              >
                {activateMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {addonsOnly
                  ? 'Pay & activate add-ons'
                  : isReactivate
                    ? 'Reactivate subscription'
                    : 'Activate subscription'}
              </Button>
              <p className="mt-3 text-center text-xs text-slate-500">
                {Number(preview?.grand_total ?? 0) > 0
                  ? 'Secure payment via Razorpay.'
                  : 'No card required when your total is ₹0.'}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBillingCheckout;
