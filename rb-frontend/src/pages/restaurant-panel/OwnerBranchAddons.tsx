import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChefHat,
  ChevronDown,
  Loader2,
  Minus,
  Monitor,
  Plus,
  Smartphone,
  Store,
  Tablet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { cn } from '@/lib/utils';
import { saasBillingApi, type AddonModule, type SubscriptionPlan } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const moneyExact = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const DEVICE_CODES = new Set(['kiosk', 'pos', 'kds']);
const CATALOG_SKIP = new Set(['delivery', 'branch']);

const DEVICE_LABELS: Record<string, string> = {
  kiosk: 'Kiosks',
  pos: 'POS',
  kds: 'KDS',
  captain_app: 'Captain App',
};

const ADDON_ICON: Record<string, typeof Monitor> = {
  kiosk: Tablet,
  pos: Monitor,
  kds: ChefHat,
  captain_app: Smartphone,
};

const unitPhrase = (addon: AddonModule) =>
  addon.billing_unit === 'per_device' ? '/ device / mo' : '/ branch / mo';

function planIncludedFor(plan: SubscriptionPlan | null | undefined, code: string): number {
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

const OwnerBranchAddons = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const branch = owner?.activeBranch ?? null;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [showOtherBranches, setShowOtherBranches] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    branch_id: number;
    addon_id: number;
    quantity: number;
    proration: { prorated_amount: string; note: string; quantity_increase: number };
  } | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const addonsQuery = useQuery({
    queryKey: ['saas-addons'],
    queryFn: () => saasBillingApi.listAddons(),
  });
  const rowsQuery = useQuery({
    queryKey: ['saas-branch-addons', restaurantId],
    queryFn: () => saasBillingApi.listBranchAddons(restaurantId!),
    enabled: !!restaurantId,
  });
  const subQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: !!restaurantId,
  });

  const cycle = subQuery.data?.billing_cycle ?? 'monthly';
  const plan = subQuery.data?.plan_detail ?? null;
  const addons = (addonsQuery.data ?? []).filter((a) => !CATALOG_SKIP.has(a.code));
  const status = subQuery.data?.status;
  const allBranches = owner?.activeRestaurant?.branches ?? [];
  const includedBranches = Math.max(1, Number(plan?.included_branches ?? 1));
  const extraBranches = Math.max(0, allBranches.length - includedBranches);
  const extraBranchUnit = plan
    ? Number(cycle === 'annual' ? plan.price_annual_per_branch : plan.price_monthly_per_branch)
    : 0;

  useEffect(() => {
    setDraft({});
    setPendingConfirm(null);
  }, [branch?.id]);

  const qtyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const row of rowsQuery.data ?? []) {
      if (row.is_active) m.set(`${row.branch}:${row.addon}`, row.quantity);
    }
    return m;
  }, [rowsQuery.data]);

  const otherBranchDeviceSummary = useMemo(() => {
    if (!branch || allBranches.length <= 1) return [];
    const deviceAddons = addons.filter((a) => DEVICE_CODES.has(a.code));
    return allBranches
      .filter((b) => b.id !== branch.id)
      .map((b) => {
        const parts = deviceAddons
          .map((addon) => {
            const qty = qtyMap.get(`${b.id}:${addon.id}`) ?? 0;
            if (qty <= 0) return null;
            return `${DEVICE_LABELS[addon.code] ?? addon.name} ×${qty}`;
          })
          .filter(Boolean);
        return {
          id: b.id,
          name: b.name,
          label: parts.length ? parts.join(' · ') : 'None',
        };
      });
  }, [addons, allBranches, branch, qtyMap]);

  const getQty = (branchId: number, addonId: number, _addon: AddonModule) => {
    const key = `${branchId}:${addonId}`;
    if (draft[key] != null) return draft[key];
    return qtyMap.get(key) ?? 0;
  };

  const lineTotal = (addon: AddonModule, qty: number) => {
    if (addon.code === 'captain_app' && planIncludedFor(plan, 'captain_app') > 0) return 0;
    if (addon.billing_unit === 'flat_per_branch') {
      return qty > 0 ? Number(cycle === 'annual' ? addon.price_annual : addon.price_monthly) : 0;
    }
    const included = planIncludedFor(plan, addon.code);
    const billQty = DEVICE_CODES.has(addon.code) ? billableUnits(qty, included) : qty;
    if (billQty <= 0) return 0;
    const unit = Number(cycle === 'annual' ? addon.price_annual : addon.price_monthly);
    return unit * billQty;
  };

  const minQty = (_addon: AddonModule) => 0;

  const runningTotal = useMemo(() => {
    const extras = extraBranches * extraBranchUnit;
    if (!branch) return extras;
    return extras + addons.reduce((sum, addon) => sum + lineTotal(addon, getQty(branch.id, addon.id, addon)), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addons, branch, draft, qtyMap, cycle, plan, extraBranches, extraBranchUnit]);

  const hasAnyEnabled = useMemo(() => {
    if (!branch) return false;
    return addons.some((addon) => getQty(branch.id, addon.id, addon) > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addons, branch, draft, qtyMap]);

  const canCheckoutAddons =
    !!branch && hasAnyEnabled && status !== 'active' && status !== 'past_due';
  const checkoutPath = `/restaurant-panel/billing/checkout?addonsOnly=1&cycle=${cycle}`;

  const applyChange = async (branchId: number, addonId: number, quantity: number, confirm = false) => {
    if (!restaurantId) return;
    const key = `${branchId}:${addonId}`;
    setDraft((d) => ({ ...d, [key]: quantity }));
    setSavingKey(key);
    try {
      const res = (await saasBillingApi.upsertBranchAddon(restaurantId, {
        branch_id: branchId,
        addon_id: addonId,
        quantity,
        confirm_proration: confirm,
      })) as {
        requires_confirmation?: boolean;
        proration?: { prorated_amount: string; note: string; quantity_increase: number };
      };
      if (res?.requires_confirmation && res.proration) {
        setPendingConfirm({
          branch_id: branchId,
          addon_id: addonId,
          quantity,
          proration: res.proration,
        });
        return;
      }
      toast.success('Updated');
      setPendingConfirm(null);
      rowsQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['saas-subscription', restaurantId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-4 pb-24">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Branch add-ons</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Editing <span className="font-medium text-slate-800">{branch?.name ?? '…'}</span>
              {' · '}
              switch branch in the top bar to change another outlet
            </p>
          </div>
          <p className="text-sm font-semibold tabular-nums text-slate-800">
            {money(runningTotal)}
            <span className="ml-1 font-medium text-slate-400">
              / {cycle === 'annual' ? 'yr' : 'mo'}
            </span>
          </p>
        </div>

        {pendingConfirm ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
            <p>
              Charge <strong>{moneyExact(pendingConfirm.proration.prorated_amount)}</strong> on next
              invoice for remaining days. {pendingConfirm.proration.note}
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                className="rounded-lg bg-orange-500 hover:bg-orange-600"
                onClick={() =>
                  void applyChange(
                    pendingConfirm.branch_id,
                    pendingConfirm.addon_id,
                    pendingConfirm.quantity,
                    true,
                  )
                }
              >
                Confirm
              </Button>
              <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setPendingConfirm(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {addonsQuery.isLoading || rowsQuery.isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
          </div>
        ) : !branch ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            Select a branch in the top bar first.
          </div>
        ) : (
          <>
            {otherBranchDeviceSummary.length > 0 ? (
              <div className="rounded-xl border border-slate-100 bg-white">
                <button
                  type="button"
                  onClick={() => setShowOtherBranches((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-600"
                >
                  <span>
                    Other branches
                    <span className="ml-1 font-normal text-slate-400">
                      ({otherBranchDeviceSummary.length}) — not changed here
                    </span>
                  </span>
                  <ChevronDown
                    className={cn('h-4 w-4 transition', showOtherBranches && 'rotate-180')}
                  />
                </button>
                {showOtherBranches ? (
                  <ul className="space-y-1 border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
                    {otherBranchDeviceSummary.map((row) => (
                      <li key={row.id} className="flex justify-between gap-3">
                        <span className="font-medium text-slate-800">{row.name}</span>
                        <span className="truncate text-right text-slate-500">{row.label}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div className="flex flex-col rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
                    <Store className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900">Extra branches</p>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                        {money(extraBranches * extraBranchUnit)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {money(extraBranchUnit)} / extra outlet / {cycle === 'annual' ? 'yr' : 'mo'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {includedBranches} included in plan · {allBranches.length} outlet
                      {allBranches.length === 1 ? '' : 's'} now
                      {extraBranches > 0 ? ` · ${extraBranches} billed` : ' · no extra charge'}
                    </p>
                  </div>
                </div>
                <div className="mt-3 border-t border-slate-50 pt-3">
                  <Button asChild variant="outline" size="sm" className="w-full rounded-lg">
                    <Link to="/restaurant-panel/branches">Add a branch</Link>
                  </Button>
                </div>
              </div>
              {addons.map((addon) => {
                const isFlat = addon.billing_unit === 'flat_per_branch';
                const isDevice = DEVICE_CODES.has(addon.code);
                const captainIncluded =
                  addon.code === 'captain_app' && planIncludedFor(plan, 'captain_app') > 0;
                const rawQty = getQty(branch.id, addon.id, addon);
                const qty = isFlat ? (rawQty > 0 ? 1 : 0) : rawQty;
                const included = planIncludedFor(plan, addon.code);
                const extra = isDevice ? billableUnits(qty, included) : qty;
                const floor = minQty(addon);
                const unit = cycle === 'annual' ? addon.price_annual : addon.price_monthly;
                const busy = savingKey === `${branch.id}:${addon.id}`;
                const nextUp = isFlat ? 1 : qty + 1;
                const nextDown = isFlat ? 0 : Math.max(floor, qty - 1);
                const rowLabel = DEVICE_LABELS[addon.code] ?? addon.name;
                const Icon = ADDON_ICON[addon.code] ?? Monitor;
                const line = lineTotal(addon, qty);

                return (
                  <div
                    key={addon.id}
                    className={cn(
                      'flex flex-col rounded-xl border bg-white p-3.5 shadow-sm',
                      qty > 0 ? 'border-orange-200' : 'border-slate-100',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                          qty > 0 ? 'bg-orange-50 text-orange-600' : 'bg-slate-50 text-slate-500',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-900">{rowLabel}</p>
                          <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                            {money(line)}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {money(unit)} {unitPhrase(addon)}
                        </p>
                        {isDevice ? (
                          <p className="mt-1 text-[11px] text-slate-400">
                            {plan
                              ? qty === 0
                                ? `${included} free in plan · set above 0 to enable`
                                : extra > 0
                                  ? `${included} free · ${extra} billed`
                                  : `${included} free · enabled`
                              : qty === 0
                                ? '0 = hidden after payment'
                                : `${extra} billed`}
                          </p>
                        ) : addon.code === 'captain_app' ? (
                          <p className="mt-1 text-[11px] text-slate-400">
                            {captainIncluded
                              ? 'Included in your plan · no extra charge'
                              : qty > 0
                                ? 'Enabled for this branch'
                                : 'Turn on to enable Captain App for this branch'}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-50 pt-3">
                      {captainIncluded ? (
                        <p className="text-xs font-medium text-emerald-700">Included</p>
                      ) : (
                        <>
                          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Qty
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 rounded-lg"
                              disabled={qty <= floor || busy}
                              onClick={() => void applyChange(branch.id, addon.id, nextDown)}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <span className="w-7 text-center text-base font-bold tabular-nums text-slate-900">
                              {busy ? '…' : qty}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-8 w-8 rounded-lg"
                              disabled={busy || (isFlat && qty >= 1)}
                              onClick={() => void applyChange(branch.id, addon.id, nextUp)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-orange-100 bg-white/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs text-slate-500">
              {branch?.name ?? 'Branch'} · add-ons
            </p>
            <p className="text-lg font-bold tabular-nums text-slate-900">
              {money(runningTotal)}
              <span className="ml-1 text-xs font-medium text-slate-400">
                / {cycle === 'annual' ? 'year' : 'month'}
              </span>
            </p>
          </div>
          {canCheckoutAddons ? (
            <Button asChild size="sm" className="rounded-lg bg-orange-500 hover:bg-orange-600">
              <Link to={checkoutPath}>Proceed to pay</Link>
            </Button>
          ) : status === 'active' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Billing active
            </span>
          ) : (
            <span className="text-xs font-medium text-orange-700">Enable at least one add-on</span>
          )}
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBranchAddons;
