import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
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
import { Textarea } from '@/components/ui/textarea';
import { saasBillingApi, type SubscriptionPlan } from '@/services/saasBillingApi';

import { emptyPlan, LIST_PATH, money, PriceField } from './saas/saasAdminShared';

const AdminSaasPlanForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<SubscriptionPlan>>(emptyPlan());

  const plansQuery = useQuery({
    queryKey: ['admin-saas-plans'],
    queryFn: () => saasBillingApi.adminListPlans(),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!isEdit || !plansQuery.data) return;
    const plan = plansQuery.data.find((p) => String(p.id) === String(id));
    if (plan) setForm(plan);
  }, [isEdit, id, plansQuery.data]);

  const annualSavings = useMemo(() => {
    const monthly = Number(form.price_monthly_per_branch || 0) * 12;
    const annual = Number(form.price_annual_per_branch || 0);
    return Math.max(0, monthly - annual);
  }, [form.price_monthly_per_branch, form.price_annual_per_branch]);

  const save = useMutation({
    mutationFn: () => saasBillingApi.adminSavePlan(form),
    onSuccess: () => {
      toast.success(isEdit ? 'Plan updated' : 'Plan created');
      qc.invalidateQueries({ queryKey: ['admin-saas-plans'] });
      navigate(`${LIST_PATH}?tab=plans`);
    },
    onError: () => toast.error('Could not save plan. Check required fields.'),
  });

  if (isEdit && plansQuery.isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Plans</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit plan' : 'Add plan'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Left: what you configure. Right: what the restaurant owner will see.
          </p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
          <div className="space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div>
              <Label className="text-sm font-semibold text-slate-800">Plan name</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Growth"
              />
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Tier</Label>
              <Select
                value={form.tier || 'starter'}
                onValueChange={(v) => setForm((f) => ({ ...f, tier: v }))}
              >
                <SelectTrigger className="mt-1.5 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="growth">Growth</SelectItem>
                  <SelectItem value="pro">Pro</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Short description</Label>
              <Textarea
                className="mt-1.5 rounded-xl"
                rows={3}
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Multi-device ops for growing restaurants."
              />
            </div>
            <PriceField
              label="Price per branch, per month"
              suffix="/ branch / month"
              value={form.price_monthly_per_branch || ''}
              onChange={(v) => setForm((f) => ({ ...f, price_monthly_per_branch: v }))}
            />
            <PriceField
              label="Price per branch, per year"
              hint="Show owners how much they save by paying yearly."
              suffix="/ branch / year"
              value={form.price_annual_per_branch || ''}
              onChange={(v) => setForm((f) => ({ ...f, price_annual_per_branch: v }))}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  ['included_branches', 'Branches included'],
                  ['included_captain_app', 'Captain App included (0 or 1)'],
                  ['included_kiosk', 'Kiosks included / branch'],
                  ['included_pos', 'POS included / branch'],
                  ['included_kds', 'KDS included / branch'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <Label className="text-sm font-semibold text-slate-800">{label}</Label>
                  <Input
                    type="number"
                    min={0}
                    className="mt-1.5 rounded-xl"
                    value={form[key] ?? 0}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, [key]: Number(e.target.value) || 0 }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">Show as Live</p>
                <p className="text-xs text-slate-500">Draft plans are hidden from restaurant owners.</p>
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
            <div className="mt-3 rounded-2xl border border-orange-100 bg-gradient-to-b from-orange-50/80 to-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900">{form.name || 'Plan name'}</h3>
                {annualSavings > 0 ? (
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                    Save {money(annualSavings)}/yr
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {form.description || 'Short benefit line for the owner.'}
              </p>
              <p className="mt-4 text-3xl font-bold text-slate-900">
                {money(form.price_monthly_per_branch || 0)}
                <span className="ml-1 text-sm font-medium text-slate-500">/ branch / month</span>
              </p>
              <p className="mt-1 text-sm text-slate-500">
                or {money(form.price_annual_per_branch || 0)} / branch / year
              </p>
              <ul className="mt-4 space-y-1.5 text-sm text-slate-600">
                <li>
                  {form.included_branches ?? 1} branch
                  {(form.included_branches ?? 1) === 1 ? '' : 'es'} included
                </li>
                <li>
                  {(form.included_captain_app ?? 0) > 0
                    ? 'Captain App included per branch'
                    : 'Captain App available as a branch add-on'}
                </li>
                <li>
                  {form.included_pos ?? 0} POS and {form.included_kds ?? 0} KDS per branch included
                </li>
                <li>{form.included_kiosk ?? 0} kiosk per branch included</li>
              </ul>
              <Button disabled className="mt-5 w-full rounded-xl bg-orange-500 opacity-90">
                Choose {form.name || 'plan'}
              </Button>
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
            <Link to={`${LIST_PATH}?tab=plans`}>Cancel</Link>
          </Button>
          {isEdit && form.id ? (
            <Button
              type="button"
              variant="outline"
              className="ml-auto rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Deactivate this plan?',
                  description:
                    'Owners will no longer be able to select this plan. You can reactivate it from the list.',
                  confirmLabel: 'Deactivate',
                });
                if (!ok) return;
                try {
                  await saasBillingApi.adminDeletePlan(form.id!);
                  toast.success('Plan deactivated');
                  qc.invalidateQueries({ queryKey: ['admin-saas-plans'] });
                  navigate(`${LIST_PATH}?tab=plans`);
                } catch {
                  toast.error('Failed to deactivate plan');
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

export default AdminSaasPlanForm;
