import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { saasBillingApi, type PricingOffer } from '@/services/saasBillingApi';

import {
  emptyOffer,
  formatReadableDate,
  fromLocalInput,
  LIST_PATH,
  money,
  offerLifecycle,
  toLocalInput,
} from './saas/saasAdminShared';

const AdminSaasOfferForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<PricingOffer>>(emptyOffer());

  const offersQuery = useQuery({
    queryKey: ['admin-saas-offers'],
    queryFn: () => saasBillingApi.adminListOffers(),
    enabled: isEdit,
  });
  const plansQuery = useQuery({
    queryKey: ['admin-saas-plans'],
    queryFn: () => saasBillingApi.adminListPlans(),
  });
  const addonsQuery = useQuery({
    queryKey: ['admin-saas-addons'],
    queryFn: () => saasBillingApi.adminListAddons(),
  });

  useEffect(() => {
    if (!isEdit || !offersQuery.data) return;
    const offer = offersQuery.data.find((o) => String(o.id) === String(id));
    if (offer) setForm(offer);
  }, [isEdit, id, offersQuery.data]);

  const previewStatus = useMemo(() => {
    const draft = {
      ...emptyOffer(),
      ...form,
      valid_from: fromLocalInput(toLocalInput(form.valid_from)),
      valid_to: fromLocalInput(toLocalInput(form.valid_to)),
      is_active: Boolean(form.is_active),
      id: form.id ?? 0,
      times_redeemed: form.times_redeemed ?? 0,
      max_redemptions: form.max_redemptions ?? null,
      plan: form.plan ?? null,
      addon: form.addon ?? null,
    } as PricingOffer;
    return offerLifecycle(draft);
  }, [form]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Partial<PricingOffer> & { id?: number } = {
        ...form,
        valid_from: fromLocalInput(toLocalInput(form.valid_from)),
        valid_to: fromLocalInput(toLocalInput(form.valid_to)),
      };
      return saasBillingApi.adminSaveOffer(payload);
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Offer updated' : 'Offer created');
      qc.invalidateQueries({ queryKey: ['admin-saas-offers'] });
      navigate(`${LIST_PATH}?tab=offers`);
    },
    onError: () => toast.error('Could not save offer.'),
  });

  if (isEdit && offersQuery.isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  const discountLabel =
    form.discount_type === 'percentage'
      ? `${form.discount_value || 0}% off`
      : form.discount_type === 'free'
        ? 'Fully free (while Live)'
        : `${money(form.discount_value || 0)} off`;

  const freePeriodLabel = (() => {
    const months = Number(form.free_duration_months || 0);
    const days = Number(form.free_duration_days || 0);
    const parts: string[] = [];
    if (months) parts.push(`${months} month${months === 1 ? '' : 's'}`);
    if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
    return parts.length ? parts.join(' + ') : null;
  })();

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Offers</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit offer' : 'Add offer'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Discounts, coupon codes, and timed free periods for plans and add-ons.
          </p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
          <div className="space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">How offers work</p>
              <ul className="mt-2 list-inside list-disc space-y-1">
                <li>
                  <strong>Discount</strong> (% / flat / free) applies while the offer is Live (start → end
                  dates).
                </li>
                <li>
                  <strong>Free period</strong> (months + days) = zero charges after activation or coupon
                  redeem — works on plan, add-on, or everything.
                </li>
                <li>
                  Leave coupon blank for auto-apply; set a code if owners must enter it on Plans.
                </li>
              </ul>
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Offer name</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Launch discount"
              />
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Applies to</Label>
              <Select
                value={form.applies_to || 'all'}
                onValueChange={(v) => setForm((f) => ({ ...f, applies_to: v }))}
              >
                <SelectTrigger className="mt-1.5 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everything</SelectItem>
                  <SelectItem value="plan">A specific plan</SelectItem>
                  <SelectItem value="addon">A specific add-on</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.applies_to === 'plan' ? (
              <div>
                <Label className="text-sm font-semibold text-slate-800">Which plan?</Label>
                <Select
                  value={form.plan != null ? String(form.plan) : ''}
                  onValueChange={(v) => setForm((f) => ({ ...f, plan: Number(v) }))}
                >
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue placeholder="Select plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {(plansQuery.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {form.applies_to === 'addon' ? (
              <div>
                <Label className="text-sm font-semibold text-slate-800">Which add-on?</Label>
                <Select
                  value={form.addon != null ? String(form.addon) : ''}
                  onValueChange={(v) => setForm((f) => ({ ...f, addon: Number(v) }))}
                >
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue placeholder="Select add-on" />
                  </SelectTrigger>
                  <SelectContent>
                    {(addonsQuery.data ?? []).map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-sm font-semibold text-slate-800">Discount type</Label>
                <Select
                  value={form.discount_type || 'percentage'}
                  onValueChange={(v) => setForm((f) => ({ ...f, discount_type: v }))}
                >
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage</SelectItem>
                    <SelectItem value="flat">Flat amount</SelectItem>
                    <SelectItem value="free">Free</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.discount_type !== 'free' ? (
                <div>
                  <Label className="text-sm font-semibold text-slate-800">
                    {form.discount_type === 'percentage' ? 'Percent off' : 'Amount off (₹)'}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    className="mt-1.5 rounded-xl"
                    value={form.discount_value || ''}
                    onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
                  />
                </div>
              ) : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-sm font-semibold text-slate-800">Starts</Label>
                <Input
                  type="datetime-local"
                  className="mt-1.5 rounded-xl"
                  value={toLocalInput(form.valid_from)}
                  onChange={(e) => setForm((f) => ({ ...f, valid_from: e.target.value }))}
                />
              </div>
              <div>
                <Label className="text-sm font-semibold text-slate-800">Ends</Label>
                <Input
                  type="datetime-local"
                  className="mt-1.5 rounded-xl"
                  value={toLocalInput(form.valid_to)}
                  onChange={(e) => setForm((f) => ({ ...f, valid_to: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">
                Coupon code (optional)
              </Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.coupon_code || ''}
                onChange={(e) => setForm((f) => ({ ...f, coupon_code: e.target.value }))}
                placeholder="Leave blank to apply automatically when Live"
              />
            </div>

            <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-4">
              <p className="text-sm font-semibold text-violet-950">Timed free period (optional)</p>
              <p className="mt-1 text-xs text-violet-900/80">
                After the restaurant activates (or redeems a coupon), matching plan / add-on charges are ₹0
                for this duration. Combine months and days — e.g. 2 months + 15 days.
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">Free months</Label>
                  <Input
                    type="number"
                    min={0}
                    className="mt-1.5 rounded-xl bg-white"
                    value={form.free_duration_months ?? 0}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, free_duration_months: Number(e.target.value) || 0 }))
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold text-slate-700">Free days</Label>
                  <Input
                    type="number"
                    min={0}
                    className="mt-1.5 rounded-xl bg-white"
                    value={form.free_duration_days ?? 0}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, free_duration_days: Number(e.target.value) || 0 }))
                    }
                  />
                </div>
              </div>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-800">Max redemptions</Label>
              <Input
                type="number"
                min={0}
                className="mt-1.5 rounded-xl"
                value={form.max_redemptions ?? ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    max_redemptions: e.target.value === '' ? null : Number(e.target.value),
                  }))
                }
                placeholder="Unlimited"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">Active</p>
                <p className="text-xs text-slate-500">Inactive offers never show as Live.</p>
              </div>
              <Switch
                checked={Boolean(form.is_active)}
                onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
              />
            </div>
          </div>

          <aside className="xl:sticky xl:top-6 xl:self-start">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Owner preview
            </p>
            <div className="mt-3 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
              <StatusPill label={previewStatus.label} tone={previewStatus.tone} />
              <h3 className="mt-3 text-lg font-bold text-slate-900">
                {form.name || 'Offer name'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {discountLabel} · applies to {form.applies_to || 'all'}
              </p>
              {freePeriodLabel ? (
                <p className="mt-2 rounded-lg bg-violet-50 px-3 py-2 text-sm font-medium text-violet-900">
                  {freePeriodLabel} free after activation / coupon redeem
                </p>
              ) : null}
              <p className="mt-3 text-sm text-slate-500">
                {formatReadableDate(fromLocalInput(toLocalInput(form.valid_from)))} –{' '}
                {formatReadableDate(fromLocalInput(toLocalInput(form.valid_to)))}
              </p>
              {form.coupon_code ? (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                  Use code <span className="text-orange-600">{form.coupon_code}</span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No coupon — applies automatically when Live.
                </p>
              )}
            </div>
          </aside>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <Button
            className="rounded-xl bg-orange-500 hover:bg-orange-600"
            disabled={save.isPending || !form.name?.trim()}
            onClick={() => save.mutate()}
          >
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link to={`${LIST_PATH}?tab=offers`}>Cancel</Link>
          </Button>
          {isEdit && form.id ? (
            <Button
              type="button"
              variant="outline"
              className="ml-auto rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Deactivate this offer?',
                  description:
                    'Restaurant owners will stop seeing this offer. You can reactivate it from the list.',
                  confirmLabel: 'Deactivate',
                });
                if (!ok) return;
                try {
                  await saasBillingApi.adminDeleteOffer(form.id!);
                  toast.success('Offer deactivated');
                  qc.invalidateQueries({ queryKey: ['admin-saas-offers'] });
                  navigate(`${LIST_PATH}?tab=offers`);
                } catch {
                  toast.error('Failed to deactivate offer');
                }
              }}
            >
              Deactivate
            </Button>
          ) : null}
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSaasOfferForm;
