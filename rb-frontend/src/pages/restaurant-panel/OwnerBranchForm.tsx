import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import DayWiseSlotHoursGrid from '@/components/restaurant-register/DayWiseSlotHoursGrid';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import BranchLocationPicker from '@/components/restaurant-panel/BranchLocationPicker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { INDIAN_STATES } from '@/constants/indianStates';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { cn } from '@/lib/utils';
import {
  createBranch,
  getBranches,
  getMyRestaurants,
  updateBranch,
} from '@/services/restaurantService';
import type { BranchWrite } from '@/types/restaurant';
import {
  DAYS,
  dayHasOpenFlexibleSlot,
  defaultFlexibleOperatingHours,
  normalizeFlexibleOperatingHours,
  toBackendFlexibleOperatingHours,
  validateFlexibleOperatingHours,
  type FlexibleOperatingHours,
} from '@/types/restaurantRegister';

type BranchFormState = BranchWrite & {
  operating_hours: FlexibleOperatingHours;
};

const inputClass = 'mt-1.5 rounded-xl border-slate-200 bg-white focus-visible:ring-orange-500/30';

const STEPS = [
  { id: 'basics', label: 'Basics' },
  { id: 'address', label: 'Address' },
  { id: 'location', label: 'Map' },
  { id: 'hours', label: 'Hours' },
  { id: 'review', label: 'Review' },
] as const;

type StepId = (typeof STEPS)[number]['id'];

const emptyForm = (): BranchFormState => ({
  name: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  google_maps_link: '',
  latitude: null,
  longitude: null,
  delivery_radius_km: 5,
  operating_hours: defaultFlexibleOperatingHours(),
  is_active: true,
  is_warehouse: false,
});

const OwnerBranchForm = () => {
  const navigate = useNavigate();
  const { branchId } = useParams<{ branchId?: string }>();
  const isEdit = Boolean(branchId);
  const ownerPanel = useOwnerPanelContext();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restaurantId, setRestaurantId] = useState<number | null>(ownerPanel?.restaurantId ?? null);
  const [restaurantName, setRestaurantName] = useState(ownerPanel?.activeRestaurant?.name ?? '');
  const [form, setForm] = useState<BranchFormState>(emptyForm);
  const [hoursError, setHoursError] = useState('');
  const [areaLabel, setAreaLabel] = useState('');
  const [areaSubtext, setAreaSubtext] = useState('');
  const [stepIndex, setStepIndex] = useState(0);

  const step = STEPS[stepIndex];

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const restaurants = await getMyRestaurants();
        if (!restaurants.length) {
          toast.error('No restaurant found');
          navigate('/restaurant-panel/branches');
          return;
        }

        const restaurant =
          restaurants.find((r) => r.id === ownerPanel?.restaurantId) ?? restaurants[0];
        setRestaurantId(restaurant.id);
        setRestaurantName(restaurant.name);

        if (!isEdit) {
          setForm(emptyForm());
          return;
        }

        const branches = await getBranches(restaurant.id);
        const branch = branches.find((b) => b.id === Number(branchId));
        if (!branch) {
          toast.error('Branch not found');
          navigate('/restaurant-panel/branches');
          return;
        }

        setForm({
          name: branch.name,
          address_line1: branch.address_line1,
          address_line2: branch.address_line2,
          city: branch.city,
          state: branch.state,
          pincode: branch.pincode,
          phone: branch.phone,
          email: branch.email,
          google_maps_link: branch.google_maps_link,
          latitude: branch.latitude != null ? Number(branch.latitude) : null,
          longitude: branch.longitude != null ? Number(branch.longitude) : null,
          delivery_radius_km: branch.delivery_radius_km ?? 5,
          operating_hours: normalizeFlexibleOperatingHours(branch.operating_hours),
          is_active: branch.is_active,
          is_warehouse: branch.is_warehouse ?? false,
        });
        setAreaLabel(branch.address_line1 || branch.name);
        setAreaSubtext([branch.city, branch.state].filter(Boolean).join(', '));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load branch');
        navigate('/restaurant-panel/branches');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [branchId, isEdit, navigate, ownerPanel?.restaurantId]);

  const validateHours = () => {
    const hasOpenDay = DAYS.some((day) => dayHasOpenFlexibleSlot(form.operating_hours[day.key]));
    if (!hasOpenDay) {
      setHoursError('At least one day must be open with a time slot');
      return false;
    }
    const scheduleError = validateFlexibleOperatingHours(form.operating_hours);
    if (scheduleError) {
      setHoursError(scheduleError);
      return false;
    }
    setHoursError('');
    return true;
  };

  const validateStep = (id: StepId): boolean => {
    if (id === 'basics') {
      if (!form.name?.trim()) {
        toast.error('Branch name is required');
        return false;
      }
      return true;
    }
    if (id === 'hours') {
      if (!validateHours()) {
        toast.error('Please set operating hours');
        return false;
      }
      return true;
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step.id)) return;
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setStepIndex((i) => Math.max(i - 1, 0));
  };

  const handleSubmit = async () => {
    if (!restaurantId) return;
    if (!validateStep('basics') || !validateHours()) return;

    setSaving(true);
    try {
      // Devices / extras are managed under Plans & Billing — not during branch setup.
      const payload: BranchWrite = {
        ...form,
        operating_hours: toBackendFlexibleOperatingHours(form.operating_hours),
      };

      if (isEdit && branchId) {
        await updateBranch(restaurantId, Number(branchId), payload);
        toast.success('Branch updated');
      } else {
        await createBranch(restaurantId, payload);
        toast.success('Branch created');
      }

      await ownerPanel?.refreshContext();
      navigate('/restaurant-panel/branches');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save branch');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <OwnerPanelLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </OwnerPanelLayout>
    );
  }

  const openDaysCount = DAYS.filter((day) =>
    dayHasOpenFlexibleSlot(form.operating_hours[day.key]),
  ).length;

  return (
    <OwnerPanelLayout>
      <div className="mx-auto w-full max-w-3xl space-y-6 pb-8">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="rounded-xl" asChild>
            <Link to="/restaurant-panel/branches">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
              {restaurantName || 'Restaurant'}
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              {isEdit ? 'Edit branch' : 'Add branch'}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Step {stepIndex + 1} of {STEPS.length}: {step.label}. Device extras are set later under
              Plans &amp; Billing.
            </p>
          </div>
        </div>

        <nav aria-label="Branch setup steps" className="flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const done = i < stepIndex;
            const current = i === stepIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (i < stepIndex) setStepIndex(i);
                  else if (i === stepIndex + 1 && validateStep(step.id)) setStepIndex(i);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                  current && 'bg-orange-500 text-white',
                  done && !current && 'bg-orange-100 text-orange-800',
                  !done && !current && 'bg-slate-100 text-slate-500',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : <span>{i + 1}</span>}
                {s.label}
              </button>
            );
          })}
        </nav>

        {step.id === 'basics' ? (
          <FormSectionCard
            icon="🏪"
            title="Branch basics"
            desc="Name and how customers or staff can reach this outlet."
            className="mb-0"
          >
            <div>
              <Label>Branch name *</Label>
              <Input
                className={inputClass}
                value={form.name || ''}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Satellite Branch"
              />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Phone</Label>
                <Input
                  className={inputClass}
                  value={form.phone || ''}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  className={inputClass}
                  value={form.email || ''}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
            </div>
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-4">
              <Checkbox
                id="is_warehouse"
                checked={Boolean(form.is_warehouse)}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, is_warehouse: checked === true }))
                }
              />
              <div>
                <Label htmlFor="is_warehouse" className="cursor-pointer font-medium text-slate-800">
                  Central warehouse branch
                </Label>
                <p className="mt-1 text-sm text-slate-500">
                  Inventory storage only — hidden from customer ordering and POS.
                </p>
              </div>
            </div>
          </FormSectionCard>
        ) : null}

        {step.id === 'address' ? (
          <FormSectionCard
            icon="📬"
            title="Address"
            desc="Postal address shown on receipts and delivery forms."
            className="mb-0"
          >
            <div className="grid gap-4">
              <div>
                <Label>Address line 1</Label>
                <Input
                  className={inputClass}
                  value={form.address_line1 || ''}
                  onChange={(e) => setForm((p) => ({ ...p, address_line1: e.target.value }))}
                  placeholder="Street, building, area"
                />
              </div>
              <div>
                <Label>Address line 2</Label>
                <Input
                  className={inputClass}
                  value={form.address_line2 || ''}
                  onChange={(e) => setForm((p) => ({ ...p, address_line2: e.target.value }))}
                  placeholder="Landmark (optional)"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label>City</Label>
                  <Input
                    className={inputClass}
                    value={form.city || ''}
                    onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>State</Label>
                  <Select
                    value={form.state || ''}
                    onValueChange={(v) => setForm((p) => ({ ...p, state: v }))}
                  >
                    <SelectTrigger className={inputClass}>
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent>
                      {INDIAN_STATES.map((state) => (
                        <SelectItem key={state} value={state}>
                          {state}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Pincode</Label>
                  <Input
                    className={inputClass}
                    value={form.pincode || ''}
                    onChange={(e) => setForm((p) => ({ ...p, pincode: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          </FormSectionCard>
        ) : null}

        {step.id === 'location' ? (
          <FormSectionCard
            icon="📍"
            title="Map & delivery area"
            desc="Search, click the map, or use your current location."
            className="mb-0"
          >
            <BranchLocationPicker
              value={{
                latitude: form.latitude,
                longitude: form.longitude,
                delivery_radius_km: form.delivery_radius_km,
                google_maps_link: form.google_maps_link || '',
                city: form.city,
                pincode: form.pincode,
                address_line1: form.address_line1,
              }}
              areaLabel={areaLabel}
              areaSubtext={areaSubtext}
              onChange={(patch) => {
                if (patch.areaLabel) setAreaLabel(patch.areaLabel);
                if (patch.areaSubtext) setAreaSubtext(patch.areaSubtext);
                setForm((p) => ({
                  ...p,
                  latitude: patch.latitude ?? p.latitude,
                  longitude: patch.longitude ?? p.longitude,
                  delivery_radius_km: patch.delivery_radius_km ?? p.delivery_radius_km,
                  google_maps_link: patch.google_maps_link ?? p.google_maps_link,
                  city: patch.city ?? p.city,
                  pincode: patch.pincode ?? p.pincode,
                  address_line1: patch.address_line1 ?? p.address_line1,
                }));
              }}
            />
          </FormSectionCard>
        ) : null}

        {step.id === 'hours' ? (
          <FormSectionCard
            icon="🕐"
            title="Operating hours"
            desc="When this branch accepts orders."
            className="mb-0"
          >
            <DayWiseSlotHoursGrid
              value={form.operating_hours}
              onChange={(operating_hours) => {
                setForm((p) => ({ ...p, operating_hours }));
                setHoursError('');
              }}
              error={hoursError}
            />
          </FormSectionCard>
        ) : null}

        {step.id === 'review' ? (
          <FormSectionCard
            icon="✅"
            title="Review & save"
            desc="Confirm the details below. You can add kiosks and other extras later from Plans & Billing."
            className="mb-0"
          >
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium text-slate-900">{form.name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-medium text-slate-900">{form.phone || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Address</dt>
                <dd className="max-w-[60%] text-right font-medium text-slate-900">
                  {[form.address_line1, form.city, form.state, form.pincode]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Map pin</dt>
                <dd className="font-medium text-slate-900">
                  {form.latitude != null && form.longitude != null
                    ? `${Number(form.latitude).toFixed(4)}, ${Number(form.longitude).toFixed(4)}`
                    : 'Not set'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Delivery radius</dt>
                <dd className="font-medium text-slate-900">{form.delivery_radius_km ?? 5} km</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
                <dt className="text-slate-500">Open days</dt>
                <dd className="font-medium text-slate-900">{openDaysCount} of 7</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-medium text-slate-900">
                  {form.is_warehouse ? 'Warehouse' : 'Customer-facing outlet'}
                </dd>
              </div>
            </dl>
            <p className="mt-4 rounded-xl bg-orange-50 px-3 py-2 text-xs text-orange-900">
              Need extra kiosks, POS, or delivery for this branch? After saving, open{' '}
              <Link to="/restaurant-panel/billing/addons" className="font-semibold underline">
                Plans &amp; Billing → Branch extras
              </Link>
              .
            </p>
          </FormSectionCard>
        ) : null}

        <div className="sticky bottom-0 z-10 flex flex-wrap justify-between gap-3 rounded-2xl border border-slate-100 bg-white/95 p-4 shadow-lg backdrop-blur">
          <Button variant="outline" className="rounded-xl" asChild>
            <Link to="/restaurant-panel/branches">Cancel</Link>
          </Button>
          <div className="flex flex-wrap gap-2">
            {stepIndex > 0 ? (
              <Button variant="outline" className="rounded-xl" type="button" onClick={goBack}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
            ) : null}
            {step.id !== 'review' ? (
              <Button
                className="rounded-xl bg-orange-500 hover:bg-orange-600"
                type="button"
                onClick={goNext}
              >
                Next
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button
                className="rounded-xl bg-orange-500 px-6 hover:bg-orange-600"
                disabled={saving}
                onClick={() => void handleSubmit()}
              >
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Building2 className="mr-2 h-4 w-4" />
                )}
                {isEdit ? 'Save changes' : 'Create branch'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBranchForm;
