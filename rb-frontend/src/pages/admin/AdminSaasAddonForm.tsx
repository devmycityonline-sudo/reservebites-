import { useEffect, useState } from 'react';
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
import { saasBillingApi, type AddonModule } from '@/services/saasBillingApi';

import {
  billingUnitLabel,
  emptyAddon,
  LIST_PATH,
  money,
  PriceField,
} from './saas/saasAdminShared';

const AdminSaasAddonForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<AddonModule>>(emptyAddon());

  const addonsQuery = useQuery({
    queryKey: ['admin-saas-addons'],
    queryFn: () => saasBillingApi.adminListAddons(),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!isEdit || !addonsQuery.data) return;
    const addon = addonsQuery.data.find((a) => String(a.id) === String(id));
    if (addon) setForm(addon);
  }, [isEdit, id, addonsQuery.data]);

  const unitSuffix =
    form.billing_unit === 'flat_per_branch' ? '/ branch' : '/ device';

  const save = useMutation({
    mutationFn: () => saasBillingApi.adminSaveAddon(form),
    onSuccess: () => {
      toast.success(isEdit ? 'Add-on updated' : 'Add-on created');
      qc.invalidateQueries({ queryKey: ['admin-saas-addons'] });
      navigate(`${LIST_PATH}?tab=addons`);
    },
    onError: () => toast.error('Could not save add-on.'),
  });

  if (isEdit && addonsQuery.isLoading) {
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
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Add-ons</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit add-on' : 'Add add-on'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Priced separately from the base plan. Owners set quantities per branch.
          </p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
          <div className="space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div>
              <Label className="text-sm font-semibold text-slate-800">Module name</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Kiosk"
              />
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Product code</Label>
              <Select
                value={form.code || 'kiosk'}
                onValueChange={(v) => setForm((f) => ({ ...f, code: v }))}
              >
                <SelectTrigger className="mt-1.5 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kiosk">Kiosk</SelectItem>
                  <SelectItem value="kds">KDS</SelectItem>
                  <SelectItem value="pos">POS</SelectItem>
                  <SelectItem value="captain_app">Captain App</SelectItem>
                  <SelectItem value="branch">Extra branch</SelectItem>
                  <SelectItem value="delivery">Delivery</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">Plain-language description</Label>
              <Textarea
                className="mt-1.5 rounded-xl"
                rows={3}
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Let customers place orders on a self-service kiosk"
              />
            </div>
            <div>
              <Label className="text-sm font-semibold text-slate-800">How is this billed?</Label>
              <Select
                value={form.billing_unit || 'per_device'}
                onValueChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    billing_unit: v as AddonModule['billing_unit'],
                  }))
                }
              >
                <SelectTrigger className="mt-1.5 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="per_device">Per device</SelectItem>
                  <SelectItem value="flat_per_branch">Per branch (flat)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <PriceField
              label="Price per month"
              suffix={`${unitSuffix} / month`}
              value={form.price_monthly || ''}
              onChange={(v) => setForm((f) => ({ ...f, price_monthly: v }))}
            />
            <PriceField
              label="Price per year"
              suffix={`${unitSuffix} / year`}
              value={form.price_annual || ''}
              onChange={(v) => setForm((f) => ({ ...f, price_annual: v }))}
            />
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">Show as Live</p>
                <p className="text-xs text-slate-500">Draft add-ons are hidden from owners.</p>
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
            <div className="mt-3 rounded-2xl border border-sky-100 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-bold text-slate-900">{form.name || 'Add-on name'}</h3>
              <p className="mt-1 text-sm text-slate-500">
                {form.description || 'Short plain description of what this unlocks.'}
              </p>
              <p className="mt-4 text-2xl font-bold text-slate-900">
                {money(form.price_monthly || 0)}
                <span className="ml-1 text-sm font-medium text-slate-500">
                  {unitSuffix} / month
                </span>
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Billed {billingUnitLabel(form.billing_unit || 'per_device')} · or{' '}
                {money(form.price_annual || 0)} / year
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm text-slate-600">
                <span className="rounded-lg border border-slate-200 px-2 py-1">−</span>
                <span className="w-8 text-center font-semibold">1</span>
                <span className="rounded-lg border border-slate-200 px-2 py-1">+</span>
                <span className="text-slate-400">quantity stepper</span>
              </div>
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
            <Link to={`${LIST_PATH}?tab=addons`}>Cancel</Link>
          </Button>
          {isEdit && form.id ? (
            <Button
              type="button"
              variant="outline"
              className="ml-auto rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Deactivate this add-on?',
                  description:
                    'Owners will no longer see this add-on for new purchases. You can reactivate it from the list.',
                  confirmLabel: 'Deactivate',
                });
                if (!ok) return;
                try {
                  await saasBillingApi.adminDeleteAddon(form.id!);
                  toast.success('Add-on deactivated');
                  qc.invalidateQueries({ queryKey: ['admin-saas-addons'] });
                  navigate(`${LIST_PATH}?tab=addons`);
                } catch {
                  toast.error('Failed to deactivate add-on');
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

export default AdminSaasAddonForm;
