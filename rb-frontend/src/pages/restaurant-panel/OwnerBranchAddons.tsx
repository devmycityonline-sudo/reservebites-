import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { saasBillingApi, type AddonModule, type SubscriptionPlan } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const moneyExact = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const DEVICE_CODES = new Set(['kiosk', 'pos', 'kds']);

const DEVICE_LABELS: Record<string, string> = {
  kiosk: 'Kiosks',
  pos: 'POS terminals',
  kds: 'KDS screens',
};

const FALLBACK_DESC: Record<string, string> = {
  kiosk: 'Self-service ordering kiosks at this branch',
  kds: 'Kitchen display screens for this branch',
  pos: 'Cashier / POS terminals for this branch',
  captain_app: 'Let waiters take orders on a phone or tablet',
  delivery: 'Take and track delivery orders for this branch',
};

const unitPhrase = (addon: AddonModule) =>
  addon.billing_unit === 'per_device' ? 'per extra device / month' : 'per branch / month';

function planIncludedFor(plan: SubscriptionPlan | null | undefined, code: string): number {
  if (!plan || !DEVICE_CODES.has(code)) return 0;
  if (code === 'kiosk') return plan.included_kiosk;
  if (code === 'pos') return plan.included_pos;
  if (code === 'kds') return plan.included_kds;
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
  const addons = addonsQuery.data ?? [];
  const status = subQuery.data?.status;
  const allBranches = owner?.activeRestaurant?.branches ?? [];

  // Never carry draft qty from one navbar branch into another.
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

  /** Snapshot of device add-ons on other branches — proves edits are not copied restaurant-wide. */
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
            return `${DEVICE_LABELS[addon.code] ?? addon.name} × ${qty}`;
          })
          .filter(Boolean);
        return {
          id: b.id,
          name: b.name,
          label: parts.length ? parts.join(', ') : 'No POS / KDS / Kiosk yet',
        };
      });
  }, [addons, allBranches, branch, qtyMap]);

  const getQty = (branchId: number, addonId: number, addon: AddonModule) => {
    const key = `${branchId}:${addonId}`;
    if (draft[key] != null) return draft[key];
    const stored = qtyMap.get(key);
    if (stored != null) return stored;
    return 0;
  };

  const lineTotal = (addon: AddonModule, qty: number) => {
    if (addon.billing_unit === 'flat_per_branch') {
      return qty > 0 ? Number(cycle === 'annual' ? addon.price_annual : addon.price_monthly) : 0;
    }
    const included = planIncludedFor(plan, addon.code);
    const billQty = DEVICE_CODES.has(addon.code) ? billableUnits(qty, included) : qty;
    if (billQty <= 0) return 0;
    const unit = Number(cycle === 'annual' ? addon.price_annual : addon.price_monthly);
    return unit * billQty;
  };

  /** Devices may be 0 (disabled). Only active kiosks can force a floor — enforced by API. */
  const minQty = (_addon: AddonModule) => 0;

  const runningTotal = useMemo(() => {
    if (!branch) return 0;
    return addons.reduce((sum, addon) => sum + lineTotal(addon, getQty(branch.id, addon.id, addon)), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addons, branch, draft, qtyMap, cycle, plan]);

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
      <div className="space-y-6 pb-28">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Billing</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Use add-ons only</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Counts apply only to the branch selected in the top bar — never to every outlet at once.
            Switch the navbar branch, then set POS / KDS / Kiosk for that outlet. After you pay,
            modules set to 0 are hidden for that branch only.
          </p>
        </div>

        {pendingConfirm ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">Before we confirm</p>
            <p className="mt-1">
              You&apos;ll be charged{' '}
              <strong>{moneyExact(pendingConfirm.proration.prorated_amount)}</strong> for the remaining
              days of this cycle (on your next invoice — not today).{' '}
              {pendingConfirm.proration.note}
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                className="rounded-xl bg-orange-500 hover:bg-orange-600"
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
              <Button variant="outline" className="rounded-xl" onClick={() => setPendingConfirm(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {addonsQuery.isLoading || rowsQuery.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : !branch ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
            Select a branch from the top bar, then set device counts for that outlet.
          </div>
        ) : (
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
                  Editing this branch only
                </p>
                <h2 className="text-lg font-bold text-slate-900">{branch.name}</h2>
              </div>
              <p className="text-sm text-slate-500">
                Add-ons total{' '}
                <span className="font-semibold text-slate-800">{money(runningTotal)}</span>
                <span className="text-slate-400">
                  {' '}
                  / {cycle === 'annual' ? 'year' : 'month'}
                </span>
              </p>
            </div>
            {otherBranchDeviceSummary.length > 0 ? (
              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-700">Other branches (not changed by edits above)</p>
                <ul className="mt-1 space-y-0.5">
                  {otherBranchDeviceSummary.map((row) => (
                    <li key={row.id}>
                      <span className="font-medium text-slate-800">{row.name}</span>
                      {' · '}
                      {row.label}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-slate-500">
                  To change another outlet, switch it in the top bar first. Set qty to 0 there if you
                  do not want that module billed.
                </p>
              </div>
            ) : null}
            <div className="mt-4 divide-y divide-slate-100">
              {addons.map((addon) => {
                const isFlat = addon.billing_unit === 'flat_per_branch';
                const isDevice = DEVICE_CODES.has(addon.code);
                const rawQty = getQty(branch.id, addon.id, addon);
                const qty = isFlat ? (rawQty > 0 ? 1 : 0) : rawQty;
                const included = planIncludedFor(plan, addon.code);
                const extra = isDevice ? billableUnits(qty, included) : qty;
                const floor = minQty(addon);
                const unit = cycle === 'annual' ? addon.price_annual : addon.price_monthly;
                const desc = addon.description?.trim() || FALLBACK_DESC[addon.code] || '';
                const busy = savingKey === `${branch.id}:${addon.id}`;
                const nextUp = isFlat ? 1 : qty + 1;
                const nextDown = isFlat ? 0 : Math.max(floor, qty - 1);
                const rowLabel = DEVICE_LABELS[addon.code] ?? addon.name;
                return (
                  <div
                    key={addon.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{rowLabel}</p>
                      <p className="mt-0.5 text-sm text-slate-500">{desc}</p>
                      {isDevice && plan ? (
                        <p className="mt-1 text-xs text-slate-500">
                          {included} included free in {plan.name} (billing only)
                          {qty === 0
                            ? ' · set above 0 to enable in sidebar'
                            : extra > 0
                              ? ` · ${extra} extra billed`
                              : ' · enabled at this count'}
                        </p>
                      ) : isDevice && !plan ? (
                        <p className="mt-1 text-xs text-slate-500">
                          {qty === 0
                            ? 'Set to 0 = hidden from sidebar · raise to enable'
                            : `${extra} billed as add-on only`}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-400">
                        {money(unit)} {unitPhrase(addon)}
                        {cycle === 'annual' ? ' (yearly rate)' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-9 w-9 rounded-lg"
                          disabled={qty <= floor || busy}
                          title={qty <= floor ? 'Already at 0' : undefined}
                          onClick={() => void applyChange(branch.id, addon.id, nextDown)}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-8 text-center text-lg font-semibold tabular-nums">
                          {busy ? '…' : qty}
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-9 w-9 rounded-lg"
                          disabled={busy || (isFlat && qty >= 1)}
                          onClick={() => void applyChange(branch.id, addon.id, nextUp)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="w-24 text-right text-sm font-semibold tabular-nums text-slate-800">
                        {money(lineTotal(addon, qty))}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-orange-100 bg-orange-50/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-orange-50/80 sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
              {branch ? `${branch.name} · add-ons only` : 'Add-ons only'}
            </p>
            <p className="text-2xl font-bold text-slate-900">
              {money(runningTotal)}
              <span className="ml-2 text-sm font-medium text-slate-500">
                / {cycle === 'annual' ? 'year' : 'month'}
              </span>
            </p>
          </div>
          {canCheckoutAddons ? (
            <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to={checkoutPath}>Proceed to pay</Link>
            </Button>
          ) : status === 'active' ? (
            <p className="text-sm font-medium text-emerald-700">Add-ons billing is active</p>
          ) : (
            <p className="text-sm font-medium text-orange-700">
              Enable at least one add-on to checkout
            </p>
          )}
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBranchAddons;
