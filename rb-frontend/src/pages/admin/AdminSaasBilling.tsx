import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { AlertTriangle, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { saasBillingApi, type AddonModule, type PricingOffer, type SubscriptionPlan } from '@/services/saasBillingApi';

import {
  billingUnitLabel,
  formatReadableDate,
  LiveBadge,
  money,
  moneyExact,
  offerLifecycle,
} from './saas/saasAdminShared';

const AdminSaasBilling = () => {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'plans';
  const [offlineReason, setOfflineReason] = useState('');
  const [offlineEnabled, setOfflineEnabled] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const setTab = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', value);
    setParams(next, { replace: true });
  };

  const plansQuery = useQuery({
    queryKey: ['admin-saas-plans'],
    queryFn: () => saasBillingApi.adminListPlans(),
  });
  const addonsQuery = useQuery({
    queryKey: ['admin-saas-addons'],
    queryFn: () => saasBillingApi.adminListAddons(),
  });
  const offersQuery = useQuery({
    queryKey: ['admin-saas-offers'],
    queryFn: () => saasBillingApi.adminListOffers(),
  });
  const invoicesQuery = useQuery({
    queryKey: ['admin-saas-invoices'],
    queryFn: () => saasBillingApi.adminListInvoices(),
    enabled: tab === 'billing',
  });

  const billingConfigQuery = useQuery({
    queryKey: ['admin-saas-billing-config'],
    queryFn: () => saasBillingApi.adminGetBillingConfig(),
  });

  const saveOfflineBillingMutation = useMutation({
    mutationFn: () =>
      saasBillingApi.adminSaveBillingConfig({
        manual_offline_billing: offlineEnabled,
        manual_offline_billing_reason: offlineReason.trim(),
      }),
    onSuccess: (res) => {
      setOfflineEnabled(Boolean(res.manual_offline_billing));
      setOfflineReason(res.manual_offline_billing_reason ?? '');
      queryClient.setQueryData(['admin-saas-billing-config'], res);
      toast.success('Offline billing settings saved');
    },
    onError: () => toast.error('Failed to save offline billing settings'),
  });

  const billingConfig = billingConfigQuery.data;
  const offlineConfigDirty =
    Boolean(billingConfig) &&
    (offlineEnabled !== Boolean(billingConfig?.manual_offline_billing) ||
      offlineReason.trim() !== (billingConfig?.manual_offline_billing_reason ?? '').trim());

  useEffect(() => {
    if (!billingConfig) return;
    setOfflineEnabled(Boolean(billingConfig.manual_offline_billing));
    setOfflineReason(billingConfig.manual_offline_billing_reason ?? '');
  }, [billingConfig]);

  const planNameById = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of plansQuery.data ?? []) m.set(p.id, p.name);
    return m;
  }, [plansQuery.data]);
  const addonNameById = useMemo(() => {
    const m = new Map<number, string>();
    for (const a of addonsQuery.data ?? []) m.set(a.id, a.name);
    return m;
  }, [addonsQuery.data]);

  const togglePlanActive = async (plan: SubscriptionPlan) => {
    const key = `plan-${plan.id}`;
    setTogglingKey(key);
    try {
      await saasBillingApi.adminSavePlan({ id: plan.id, is_active: !plan.is_active });
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-plans'] });
      toast.success(plan.is_active ? 'Plan deactivated' : 'Plan activated');
    } catch {
      toast.error('Failed to update plan status');
    } finally {
      setTogglingKey(null);
    }
  };

  const toggleAddonActive = async (addon: AddonModule) => {
    const key = `addon-${addon.id}`;
    setTogglingKey(key);
    try {
      await saasBillingApi.adminSaveAddon({ id: addon.id, is_active: !addon.is_active });
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-addons'] });
      toast.success(addon.is_active ? 'Add-on deactivated' : 'Add-on activated');
    } catch {
      toast.error('Failed to update add-on status');
    } finally {
      setTogglingKey(null);
    }
  };

  const toggleOfferActive = async (offer: PricingOffer) => {
    const key = `offer-${offer.id}`;
    setTogglingKey(key);
    try {
      await saasBillingApi.adminSaveOffer({ id: offer.id, is_active: !offer.is_active });
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-offers'] });
      toast.success(offer.is_active ? 'Offer deactivated' : 'Offer activated');
    } catch {
      toast.error('Failed to update offer status');
    } finally {
      setTogglingKey(null);
    }
  };

  const deactivatePlan = async (plan: SubscriptionPlan) => {
    const ok = await confirmAction({
      title: 'Deactivate this plan?',
      description:
        'Owners will no longer be able to select this plan. Existing subscriptions are not changed. You can reactivate it anytime.',
      confirmLabel: 'Deactivate',
    });
    if (!ok) return;
    try {
      await saasBillingApi.adminDeletePlan(plan.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-plans'] });
      toast.success('Plan deactivated');
    } catch {
      toast.error('Failed to deactivate plan');
    }
  };

  const deactivateAddon = async (addon: AddonModule) => {
    const ok = await confirmAction({
      title: 'Deactivate this add-on?',
      description:
        'Owners will no longer see this add-on for new purchases. You can reactivate it anytime.',
      confirmLabel: 'Deactivate',
    });
    if (!ok) return;
    try {
      await saasBillingApi.adminDeleteAddon(addon.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-addons'] });
      toast.success('Add-on deactivated');
    } catch {
      toast.error('Failed to deactivate add-on');
    }
  };

  const deactivateOffer = async (offer: PricingOffer) => {
    const ok = await confirmAction({
      title: 'Deactivate this offer?',
      description:
        'Restaurant owners will stop seeing this offer. Redeemed coupons stay on file. You can reactivate it anytime.',
      confirmLabel: 'Deactivate',
    });
    if (!ok) return;
    try {
      await saasBillingApi.adminDeleteOffer(offer.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-saas-offers'] });
      toast.success('Offer deactivated');
    } catch {
      toast.error('Failed to deactivate offer');
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Superadmin</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Plans &amp; Billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage what restaurant owners see for SaaS plans, add-ons, and offers. Device ops pricing lives
            under Settings / Device allocations — a separate bill.
          </p>
        </div>

        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="min-w-0 flex-1 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Manual offline billing</h2>
                <p className="mt-1 text-xs text-slate-600">
                  When enabled, new restaurant activations skip Razorpay mandate verification. Use only
                  for trusted offline collections. A reason is required and logged with your admin account.
                </p>
              </div>
              <div className="flex flex-col gap-3 rounded-xl border border-amber-100 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-semibold text-slate-800">Enable manual offline billing</p>
                <Switch
                  checked={offlineEnabled}
                  onCheckedChange={setOfflineEnabled}
                  aria-label="Enable manual offline billing"
                />
              </div>
              {offlineEnabled ? (
                <div className="space-y-2">
                  <label htmlFor="offline-billing-reason" className="text-sm font-semibold text-slate-800">
                    Reason (required)
                  </label>
                  <Textarea
                    id="offline-billing-reason"
                    value={offlineReason}
                    onChange={(e) => setOfflineReason(e.target.value)}
                    placeholder="e.g. Pilot partner — invoice collected offline until Razorpay KYC completes"
                    rows={3}
                    className="resize-none bg-white"
                  />
                </div>
              ) : null}
              {billingConfig?.manual_offline_billing_enabled_at ? (
                <p className="text-xs text-slate-500">
                  Last enabled{' '}
                  {format(parseISO(billingConfig.manual_offline_billing_enabled_at), 'dd MMM yyyy, h:mm a')}
                  {billingConfig.manual_offline_billing_enabled_by_name
                    ? ` by ${billingConfig.manual_offline_billing_enabled_by_name}`
                    : ''}
                </p>
              ) : null}
              <Button
                type="button"
                className="rounded-xl bg-orange-500 hover:bg-orange-600"
                disabled={
                  !offlineConfigDirty ||
                  saveOfflineBillingMutation.isPending ||
                  (offlineEnabled && !offlineReason.trim())
                }
                onClick={() => saveOfflineBillingMutation.mutate()}
              >
                {saveOfflineBillingMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Save offline billing
              </Button>
            </div>
          </div>
        </section>

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="h-auto flex-wrap rounded-xl bg-slate-100 p-1">
            <TabsTrigger value="plans" className="rounded-lg px-4 py-2">
              Plans
            </TabsTrigger>
            <TabsTrigger value="addons" className="rounded-lg px-4 py-2">
              Add-ons
            </TabsTrigger>
            <TabsTrigger value="offers" className="rounded-lg px-4 py-2">
              Offers
            </TabsTrigger>
            <TabsTrigger value="billing" className="rounded-lg px-4 py-2">
              Billing history
            </TabsTrigger>
          </TabsList>

          <TabsContent value="plans" className="mt-0 space-y-4">
            <div className="flex justify-end">
              <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/admin/saas-billing/plans/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add plan
                </Link>
              </Button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Price / branch / month</th>
                    <th className="px-5 py-3">Price / branch / year</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Active</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {plansQuery.isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-orange-500" />
                      </td>
                    </tr>
                  ) : (plansQuery.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                        No plans yet.
                      </td>
                    </tr>
                  ) : (
                    (plansQuery.data ?? []).map((plan) => (
                      <tr key={plan.id} className="border-t border-slate-50">
                        <td className="px-5 py-3 font-semibold text-slate-900">{plan.name}</td>
                        <td className="px-5 py-3 tabular-nums">{money(plan.price_monthly_per_branch)}</td>
                        <td className="px-5 py-3 tabular-nums">{money(plan.price_annual_per_branch)}</td>
                        <td className="px-5 py-3">
                          <LiveBadge live={plan.is_active} />
                        </td>
                        <td className="px-5 py-3">
                          <Switch
                            checked={plan.is_active}
                            disabled={togglingKey === `plan-${plan.id}`}
                            onCheckedChange={() => void togglePlanActive(plan)}
                            aria-label={plan.is_active ? 'Deactivate plan' : 'Activate plan'}
                          />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button asChild size="icon" variant="ghost" className="rounded-lg">
                              <Link to={`/admin/saas-billing/plans/${plan.id}/edit`} aria-label="Edit plan">
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="rounded-lg text-red-600 hover:text-red-700"
                              aria-label="Deactivate plan"
                              onClick={() => void deactivatePlan(plan)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="addons" className="mt-0 space-y-4">
            <div className="flex justify-end">
              <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/admin/saas-billing/addons/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add add-on
                </Link>
              </Button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Module name</th>
                    <th className="px-5 py-3">Billing unit</th>
                    <th className="px-5 py-3">Price / month</th>
                    <th className="px-5 py-3">Price / year</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Active</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {addonsQuery.isLoading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-orange-500" />
                      </td>
                    </tr>
                  ) : (
                    (addonsQuery.data ?? []).map((addon) => (
                      <tr key={addon.id} className="border-t border-slate-50">
                        <td className="px-5 py-3 font-semibold text-slate-900">{addon.name}</td>
                        <td className="px-5 py-3 text-slate-600">{billingUnitLabel(addon.billing_unit)}</td>
                        <td className="px-5 py-3 tabular-nums">{money(addon.price_monthly)}</td>
                        <td className="px-5 py-3 tabular-nums">{money(addon.price_annual)}</td>
                        <td className="px-5 py-3">
                          <LiveBadge live={addon.is_active} />
                        </td>
                        <td className="px-5 py-3">
                          <Switch
                            checked={addon.is_active}
                            disabled={togglingKey === `addon-${addon.id}`}
                            onCheckedChange={() => void toggleAddonActive(addon)}
                            aria-label={addon.is_active ? 'Deactivate add-on' : 'Activate add-on'}
                          />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button asChild size="icon" variant="ghost" className="rounded-lg">
                              <Link to={`/admin/saas-billing/addons/${addon.id}/edit`} aria-label="Edit add-on">
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="rounded-lg text-red-600 hover:text-red-700"
                              aria-label="Deactivate add-on"
                              onClick={() => void deactivateAddon(addon)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="offers" className="mt-0 space-y-4">
            <div className="flex justify-end">
              <Button asChild className="rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/admin/saas-billing/offers/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add offer
                </Link>
              </Button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Applies to</th>
                    <th className="px-5 py-3">Discount</th>
                    <th className="px-5 py-3">Date range</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Active</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {offersQuery.isLoading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-orange-500" />
                      </td>
                    </tr>
                  ) : (
                    (offersQuery.data ?? []).map((offer) => {
                      const life = offerLifecycle(offer);
                      const applies =
                        offer.applies_to === 'plan' && offer.plan
                          ? `Plan · ${planNameById.get(offer.plan) || offer.plan}`
                          : offer.applies_to === 'addon' && offer.addon
                            ? `Add-on · ${addonNameById.get(offer.addon) || offer.addon}`
                            : offer.applies_to === 'all'
                              ? 'Everything'
                              : offer.applies_to;
                      const discount =
                        offer.discount_type === 'percentage'
                          ? `${offer.discount_value}% off`
                          : offer.discount_type === 'free'
                            ? 'Free'
                            : `${money(offer.discount_value)} off`;
                      return (
                        <tr key={offer.id} className="border-t border-slate-50">
                          <td className="px-5 py-3 font-semibold text-slate-900">{offer.name}</td>
                          <td className="px-5 py-3 text-slate-600">{applies}</td>
                          <td className="px-5 py-3">{discount}</td>
                          <td className="px-5 py-3 text-slate-600">
                            {formatReadableDate(offer.valid_from)} – {formatReadableDate(offer.valid_to)}
                          </td>
                          <td className="px-5 py-3">
                            <StatusPill label={life.label} tone={life.tone} />
                          </td>
                          <td className="px-5 py-3">
                            <Switch
                              checked={offer.is_active}
                              disabled={togglingKey === `offer-${offer.id}`}
                              onCheckedChange={() => void toggleOfferActive(offer)}
                              aria-label={offer.is_active ? 'Deactivate offer' : 'Activate offer'}
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button asChild size="icon" variant="ghost" className="rounded-lg">
                                <Link to={`/admin/saas-billing/offers/${offer.id}/edit`} aria-label="Edit offer">
                                  <Pencil className="h-4 w-4" />
                                </Link>
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="rounded-lg text-red-600 hover:text-red-700"
                                aria-label="Deactivate offer"
                                onClick={() => void deactivateOffer(offer)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="billing" className="mt-0 space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Restaurant</th>
                    <th className="px-5 py-3">Period</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoicesQuery.isLoading ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-12 text-center">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-orange-500" />
                      </td>
                    </tr>
                  ) : (invoicesQuery.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                        No invoices yet.
                      </td>
                    </tr>
                  ) : (
                    (invoicesQuery.data ?? []).map((inv) => (
                      <tr key={inv.id} className="border-t border-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">{inv.restaurant_name}</td>
                        <td className="px-5 py-3 text-slate-600">
                          {formatReadableDate(inv.period_start)} – {formatReadableDate(inv.period_end)}
                        </td>
                        <td className="px-5 py-3 font-semibold tabular-nums text-orange-600">
                          {moneyExact(inv.grand_total)}
                        </td>
                        <td className="px-5 py-3">
                          <StatusPill
                            label={inv.status === 'paid' ? 'Paid' : inv.status === 'past_due' ? 'Past due' : inv.status}
                            tone={
                              inv.status === 'paid'
                                ? 'green'
                                : inv.status === 'past_due'
                                  ? 'amber'
                                  : 'slate'
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSaasBilling;
