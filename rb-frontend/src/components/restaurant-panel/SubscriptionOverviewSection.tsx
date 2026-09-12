import { useMemo } from 'react';
import { format } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CreditCard, ExternalLink, Loader2, Receipt, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import SubscriptionStatusBadge, {
  isSubscriptionCancelling,
} from '@/components/restaurant-panel/SubscriptionStatusBadge';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { ACTIVATION_CANCELLED, reactivateCheckoutPath, resumeCheckoutPath } from '@/lib/saasBillingUrls';
import { isPendingActivationWithPlan, needsPlanSelection } from '@/lib/saasBillingUtils';
import { openRazorpayCheckout, type RazorpaySuccessResponse } from '@/lib/razorpayCheckout';
import {
  saasBillingApi,
  type BranchAddonRow,
  type RestaurantSubscription,
} from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function formatBillingDate(value: string | null | undefined) {
  if (!value) return null;
  try {
    return format(new Date(value), 'd MMM yyyy');
  } catch {
    return null;
  }
}

function planUnitPrice(sub: RestaurantSubscription) {
  const plan = sub.plan_detail;
  if (!plan) return null;
  return sub.billing_cycle === 'annual'
    ? plan.price_annual_per_branch
    : plan.price_monthly_per_branch;
}

function planIncludedFor(
  plan: RestaurantSubscription['plan_detail'],
  code: string,
): number {
  if (!plan) return 0;
  if (code === 'kiosk') return plan.included_kiosk;
  if (code === 'pos') return plan.included_pos;
  if (code === 'kds') return plan.included_kds;
  if (code === 'captain_app') return Number(plan.included_captain_app ?? 0);
  if (code === 'branch') return Number(plan.included_branches ?? 1);
  return 0;
}

function billableUnits(total: number, included: number): number {
  return Math.max(0, total - included);
}

type AddonChip = {
  key: string;
  label: string;
  quantity: number;
  note: string | null;
};

function summarizeBranchAddons(
  rows: BranchAddonRow[],
  plan: RestaurantSubscription['plan_detail'] | null | undefined,
) {
  const byBranch = new Map<string, BranchAddonRow[]>();
  for (const row of rows) {
    if (!row.is_active || row.quantity <= 0) continue;
    const list = byBranch.get(row.branch_name) ?? [];
    list.push(row);
    byBranch.set(row.branch_name, list);
  }
  return Array.from(byBranch.entries()).map(([branchName, items]) => {
    const chips: AddonChip[] = items.map((row) => {
      const label = row.addon_detail.name;
      if (row.addon_detail.billing_unit === 'flat_per_branch') {
        return { key: `${row.branch}-${row.addon_detail.code}`, label, quantity: 1, note: 'Enabled' };
      }
      const included = planIncludedFor(plan, row.addon_detail.code);
      const extra = billableUnits(row.quantity, included);
      let note: string | null = null;
      if (plan) {
        note =
          extra > 0
            ? `${included} included · ${extra} extra`
            : `${included} included · no extra charge`;
      }
      return {
        key: `${row.branch}-${row.addon_detail.code}`,
        label,
        quantity: row.quantity,
        note,
      };
    });
    return { branchName, chips };
  });
}

type Props = {
  restaurantId: number;
};

const SubscriptionOverviewSection = ({ restaurantId }: Props) => {
  const qc = useQueryClient();

  const subQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId),
  });

  const invoicesQuery = useQuery({
    queryKey: ['saas-invoices', restaurantId],
    queryFn: () => saasBillingApi.listInvoices(restaurantId),
  });

  const addonsQuery = useQuery({
    queryKey: ['saas-branch-addons', restaurantId],
    queryFn: () => saasBillingApi.listBranchAddons(restaurantId),
  });

  const paymentQuery = useQuery({
    queryKey: ['saas-payment-method', restaurantId],
    queryFn: () => saasBillingApi.getPaymentMethod(restaurantId),
  });

  const sub = subQuery.data;
  const latestInvoice = invoicesQuery.data?.[0] ?? null;
  const unpaidInvoice =
    (invoicesQuery.data ?? []).find(
      (inv) => inv.status === 'open' || inv.status === 'past_due',
    ) ?? null;
  const renewOverdue = Boolean(
    sub?.next_billing_date && new Date(sub.next_billing_date).getTime() < Date.now(),
  );
  const needsRenewalPay =
    sub?.status === 'past_due' || (renewOverdue && Boolean(unpaidInvoice));
  const branchSummaries = useMemo(
    () => summarizeBranchAddons(addonsQuery.data ?? [], sub?.plan_detail),
    [addonsQuery.data, sub?.plan_detail],
  );

  const updatePaymentMutation = useMutation({
    mutationFn: async () => {
      const init = await saasBillingApi.initiatePaymentMethodUpdate(restaurantId);
      const mandate = init.mandate_order;
      const key = init.razorpay_key_id;
      if (!key || !mandate?.id) {
        throw new Error('Razorpay is not configured. Contact support to update your payment method.');
      }

      let paymentId: string | undefined;
      await new Promise<void>((resolve, reject) => {
        void openRazorpayCheckout({
          key,
          amount: mandate.amount ?? 100,
          currency: mandate.currency || 'INR',
          name: 'ReserveBites',
          description: '₹1 verification — update your saved payment method for plan billing.',
          order_id: mandate.id,
          prefill: init.checkout_prefill
            ? {
                name: init.checkout_prefill.name || undefined,
                email: init.checkout_prefill.email || undefined,
                contact: init.checkout_prefill.contact || undefined,
              }
            : undefined,
          theme: { color: '#ea580c' },
          handler: (response: RazorpaySuccessResponse) => {
            paymentId = response.razorpay_payment_id;
            resolve();
          },
          modal: {
            ondismiss: () => reject(new Error(ACTIVATION_CANCELLED)),
          },
        }).catch(reject);
      });

      return saasBillingApi.confirmPaymentMethodUpdate(restaurantId, paymentId!);
    },
    onSuccess: () => {
      toast.success('Payment method updated');
      qc.invalidateQueries({ queryKey: ['saas-payment-method', restaurantId] });
    },
    onError: (e: Error) => {
      if (e.message === ACTIVATION_CANCELLED) {
        toast.info('Payment update cancelled');
        return;
      }
      toast.error(e.message || 'Could not update payment method');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => saasBillingApi.cancelSubscription(restaurantId),
    onSuccess: (data) => {
      const end =
        formatBillingDate(data.current_period_end) ||
        formatBillingDate(data.next_billing_date) ||
        'the end of your billing period';
      toast.success(`Cancellation scheduled — access until ${end}`);
      qc.invalidateQueries({ queryKey: ['saas-subscription', restaurantId] });
      qc.invalidateQueries({ queryKey: ['saas-branch-addons', restaurantId] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not cancel subscription'),
  });

  const undoCancelMutation = useMutation({
    mutationFn: () => saasBillingApi.reactivateSubscription(restaurantId),
    onSuccess: () => {
      toast.success('Cancellation undone — your subscription will renew as normal');
      qc.invalidateQueries({ queryKey: ['saas-subscription', restaurantId] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not reactivate subscription'),
  });

  const payInvoiceMutation = useMutation({
    mutationFn: async () => {
      if (!unpaidInvoice) throw new Error('No unpaid invoice');
      const existing = (unpaidInvoice.razorpay_addon_payment_link || '').trim();
      if (existing) return existing;
      const invoice = await saasBillingApi.ensureInvoicePaymentLink(restaurantId, unpaidInvoice.id);
      const url = (invoice.razorpay_addon_payment_link || '').trim();
      if (!url) throw new Error('Could not create a payment link. Try again or contact support.');
      return url;
    },
    onSuccess: (url) => {
      qc.invalidateQueries({ queryKey: ['saas-invoices', restaurantId] });
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not open payment'),
  });

  const handleCancel = async () => {
    const endDate =
      formatBillingDate(sub?.current_period_end) ||
      formatBillingDate(sub?.next_billing_date) ||
      'the end of your current billing period';
    const ok = await confirmAction({
      title: 'Cancel subscription?',
      description: `Your plan stays active until ${endDate}. After that you'll have read-only access — your data is kept and you can reactivate anytime from Plans & Billing.`,
      confirmLabel: 'Cancel subscription',
      cancelLabel: 'Keep subscription',
      destructive: true,
    });
    if (ok) cancelMutation.mutate();
  };

  const loading =
    subQuery.isLoading || invoicesQuery.isLoading || addonsQuery.isLoading || paymentQuery.isLoading;

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  if (sub && needsPlanSelection(sub)) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <div className="flex items-start gap-3">
            <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-3">
              <p>
                <span className="font-semibold">Pick a plan to start taking orders.</span> Live
                Orders, POS, and KDS unlock once you choose a subscription plan.
              </p>
              <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/restaurant-panel/billing/plans">View plans</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (sub && isPendingActivationWithPlan(sub) && sub.plan_detail) {
    const checkoutPath = resumeCheckoutPath(sub);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <div className="flex items-start gap-3">
            <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-3">
              <p>
                <span className="font-semibold">Finish activating your {sub.plan_detail.name} plan.</span>{' '}
                Complete the ₹1 payment authorization to start billing (
                {sub.billing_cycle === 'annual' ? 'yearly' : 'monthly'}).
              </p>
              {checkoutPath ? (
                <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
                  <Link to={checkoutPath}>Resume checkout</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <p className="text-sm text-slate-500">
          <Link to="/restaurant-panel/billing/plans" className="text-orange-600 hover:underline">
            Browse other plans
          </Link>
        </p>
      </div>
    );
  }

  const unitPrice = sub ? planUnitPrice(sub) : null;
  const renewDate = formatBillingDate(sub?.next_billing_date || sub?.current_period_end);
  const periodEnd = formatBillingDate(sub?.current_period_end);
  const reactivatePath = sub ? reactivateCheckoutPath(sub) : null;
  const isCancelling = isSubscriptionCancelling(sub);
  const isAddonsOnly = Boolean(sub?.status === 'active' && !sub.plan_detail);
  const planTitle = sub?.plan_detail?.name ?? (isAddonsOnly ? 'Add-ons only' : 'No plan selected');
  const planSubtitle = sub?.plan_detail && unitPrice != null
    ? `${money(unitPrice)} / branch / ${sub.billing_cycle === 'annual' ? 'year' : 'month'} · ${
        sub.billing_cycle === 'annual' ? 'Yearly' : 'Monthly'
      } billing`
    : sub?.status === 'trial'
      ? 'You are on a free trial. Pick a plan when you are ready.'
      : sub?.status === 'cancelled'
        ? 'Your subscription is cancelled but access continues until the period ends.'
        : isAddonsOnly
          ? 'No base plan — you are billed only for active branch add-ons.'
          : 'Choose a plan to get started.';

  return (
    <div className="space-y-6">
      {isCancelling && periodEnd ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span className="font-semibold">Cancelled — access until {periodEnd}.</span> Live Orders,
          POS, and KDS stay available until then. Undo below to keep your subscription renewing.
        </div>
      ) : null}
      {needsRenewalPay ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950">
          <p>
            <span className="font-semibold">Renewal payment is overdue.</span> Live Orders, kiosk,
            and POS stay locked until this invoice is paid in restaurant billing — not customer
            order history.
          </p>
          {unpaidInvoice ? (
            <Button
              className="mt-3 rounded-xl bg-orange-500 hover:bg-orange-600"
              disabled={payInvoiceMutation.isPending}
              onClick={() => payInvoiceMutation.mutate()}
            >
              {payInvoiceMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Pay {money(unpaidInvoice.grand_total)} now
            </Button>
          ) : (
            <Link
              to="/restaurant-panel/billing/history"
              className="mt-3 inline-flex text-sm font-semibold text-orange-700 hover:underline"
            >
              Open billing history
            </Link>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
            <CreditCard className="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Subscription</p>
            <p className="text-sm font-bold text-slate-900">Manage your plan &amp; billing</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {sub?.status === 'cancelled' ? (
          reactivatePath ? (
            <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to={reactivatePath}>Reactivate subscription</Link>
            </Button>
          ) : (
            <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to="/restaurant-panel/billing/plans">Choose a plan</Link>
            </Button>
          )
        ) : null}
        {isCancelling ? (
          <Button
            className="rounded-xl bg-orange-500 hover:bg-orange-600"
            disabled={undoCancelMutation.isPending}
            onClick={() => undoCancelMutation.mutate()}
          >
            {undoCancelMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Undo cancellation
          </Button>
        ) : null}
        <Button asChild variant="outline" className="rounded-xl">
          <Link to="/restaurant-panel/billing/plans">
            {isAddonsOnly ? 'Add a base plan' : 'Change plan'}
          </Link>
        </Button>
        {sub?.status === 'active' && !isCancelling ? (
          <Button
            variant="outline"
            className="rounded-xl border-red-200 text-red-700 hover:bg-red-50"
            disabled={cancelMutation.isPending}
            onClick={() => void handleCancel()}
          >
            {cancelMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Cancel subscription
          </Button>
        ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:col-span-2 xl:col-span-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {isAddonsOnly ? 'Billing mode' : 'Current plan'}
              </p>
              <h2 className="mt-1 truncate text-xl font-bold text-slate-900">{planTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{planSubtitle}</p>
            </div>
            {sub ? (
              <SubscriptionStatusBadge
                status={sub.status}
                cancelAtPeriodEnd={sub.cancel_at_period_end}
              />
            ) : null}
          </div>
          {!sub?.plan_detail && (sub?.status === 'trial' || isAddonsOnly) ? (
            <Button asChild className="mt-4 rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to="/restaurant-panel/billing/plans">
                {isAddonsOnly ? 'Browse plans' : 'Choose a plan'}
              </Link>
            </Button>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-slate-400">
            <CalendarClock className="h-4 w-4" />
            <p className="text-xs font-semibold uppercase tracking-wide">Renewal</p>
          </div>
          {isCancelling && periodEnd ? (
            <p className="mt-2 text-sm text-slate-800">
              Access ends on <strong>{periodEnd}</strong> — no further charges
            </p>
          ) : sub?.status === 'past_due' || renewOverdue ? (
            <p className="mt-2 text-sm text-red-700">
              Overdue since <strong>{renewDate || periodEnd}</strong>
            </p>
          ) : sub?.status === 'active' && renewDate ? (
            <p className="mt-2 text-sm text-slate-800">
              Renews on <strong>{renewDate}</strong>
            </p>
          ) : sub?.status === 'cancelled' && periodEnd ? (
            <p className="mt-2 text-sm text-slate-800">
              Access ends on <strong>{periodEnd}</strong>
            </p>
          ) : sub?.status === 'trial' && sub.trial_days_remaining != null ? (
            <p className="mt-2 text-sm text-slate-800">
              Trial — {sub.trial_days_remaining} day{sub.trial_days_remaining === 1 ? '' : 's'} left
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Renewal dates appear after activation.</p>
          )}
          {periodEnd && sub?.status === 'active' && !isCancelling ? (
            <p className="mt-1 text-xs text-slate-400">Current period ends {periodEnd}</p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-slate-400">
            <Wallet className="h-4 w-4" />
            <p className="text-xs font-semibold uppercase tracking-wide">Payment method</p>
          </div>
          {paymentQuery.data?.has_method && paymentQuery.data.summary ? (
            <p className="mt-2 text-sm font-medium text-slate-800">{paymentQuery.data.summary.label}</p>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No payment method on file yet.</p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-3 rounded-xl"
            disabled={
              updatePaymentMutation.isPending ||
              sub?.status === 'trial' ||
              sub?.status === 'cancelled'
            }
            onClick={() => updatePaymentMutation.mutate()}
          >
            {updatePaymentMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Update payment method
          </Button>
          {sub?.status === 'trial' ? (
            <p className="mt-2 text-xs text-slate-400">Available after you activate a plan.</p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-slate-400">
            <Receipt className="h-4 w-4" />
            <p className="text-xs font-semibold uppercase tracking-wide">This period&apos;s cost</p>
          </div>
          {latestInvoice ? (
            <>
              <p className="mt-2 text-2xl font-bold text-slate-900">{money(latestInvoice.grand_total)}</p>
              <p className="mt-1 text-xs text-slate-400">
                Latest invoice · {formatBillingDate(latestInvoice.period_end || latestInvoice.generated_at)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No invoices yet.</p>
          )}
          <Link
            to="/restaurant-panel/billing/history"
            className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:underline"
          >
            View billing history
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Branch add-ons</p>
            <p className="mt-1 text-sm text-slate-500">
              {isAddonsOnly
                ? 'These modules are what you are billed for each period.'
                : 'Extras beyond what your plan includes.'}
            </p>
          </div>
          <Link
            to="/restaurant-panel/billing/addons"
            className="text-sm font-medium text-orange-600 hover:underline"
          >
            Manage add-ons
          </Link>
        </div>
        {branchSummaries.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {branchSummaries.map((row) => (
              <div
                key={row.branchName}
                className="rounded-xl border border-slate-100 bg-slate-50/80 p-4"
              >
                <p className="text-sm font-semibold text-slate-900">{row.branchName}</p>
                <ul className="mt-3 space-y-2">
                  {row.chips.map((chip) => (
                    <li
                      key={chip.key}
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800">{chip.label}</p>
                        {chip.note ? (
                          <p className="text-xs text-slate-500">{chip.note}</p>
                        ) : null}
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        ×{chip.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No active branch extras.</p>
        )}
      </section>
    </div>
  );
};

export default SubscriptionOverviewSection;
