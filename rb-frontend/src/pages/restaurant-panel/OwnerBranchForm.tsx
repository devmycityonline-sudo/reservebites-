import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Building2, Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';

import DayWiseSlotHoursGrid from '@/components/restaurant-register/DayWiseSlotHoursGrid';
import FormSectionCard from '@/components/restaurant-register/FormSectionCard';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import BranchLocationPicker from '@/components/restaurant-panel/BranchLocationPicker';
import DeviceQtyField from '@/components/restaurant-panel/DeviceQtyField';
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
import {
  computeMonthlyDeviceCost,
  deviceProvisioningApi,
} from '@/services/deviceProvisioningApi';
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
  type FlexibleOperatingHours,
} from '@/types/restaurantRegister';

type BranchFormState = BranchWrite & {
  operating_hours: FlexibleOperatingHours;
};

const inputClass = 'mt-1.5 rounded-xl border-slate-200 bg-white focus-visible:ring-orange-500/30';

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
  const [deviceQty, setDeviceQty] = useState({ kiosk_qty: 1, pos_qty: 1, kds_qty: 1 });
  const [hoursError, setHoursError] = useState('');
  const [areaLabel, setAreaLabel] = useState('');
  const [areaSubtext, setAreaSubtext] = useState('');

  const pricingQuery = useQuery({
    queryKey: ['device-pricing'],
    queryFn: () => deviceProvisioningApi.getPricing(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const previewMonthlyCost = useMemo(() => {
    if (!pricingQuery.data) return null;
    return computeMonthlyDeviceCost(deviceQty, pricingQuery.data);
  }, [deviceQty, pricingQuery.data]);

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

        const restaurant = restaurants.find((r) => r.id === ownerPanel?.restaurantId) ?? restaurants[0];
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
        setDeviceQty({
          kiosk_qty: branch.kiosk_qty ?? 1,
          pos_qty: branch.pos_qty ?? 1,
          kds_qty: branch.kds_qty ?? 1,
        });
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
    setHoursError('');
    return true;
  };

  const handleSubmit = async () => {
    if (!restaurantId) return;
    if (!form.name?.trim()) {
      toast.error('Branch name is required');
      return;
    }
    if (!validateHours()) {
      toast.error('Please set operating hours');
      return;
    }

    setSaving(true);
    try {
      const payload: BranchWrite = {
        ...form,
        operating_hours: toBackendFlexibleOperatingHours(form.operating_hours),
        kiosk_qty: deviceQty.kiosk_qty,
        pos_qty: deviceQty.pos_qty,
        kds_qty: deviceQty.kds_qty,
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

  return (
    <OwnerPanelLayout>
      <div className="w-full space-y-6 pb-8">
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
              Set up outlet details, location, hours, and devices.
            </p>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
        <FormSectionCard
          icon="🏪"
          title="Branch details"
          desc="Name and contact info customers and staff will see."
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

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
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
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              <Select value={form.state || ''} onValueChange={(v) => setForm((p) => ({ ...p, state: v }))}>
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
        </FormSectionCard>

        <FormSectionCard
          icon="📍"
          title="Location & delivery area"
          desc="Search, click the map, or use your current location — no need to type coordinates."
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
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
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

          <FormSectionCard
            icon="🖥️"
            title="Outlet devices"
            desc="Each branch includes 1 kiosk, 1 POS, and 1 KDS in the per-outlet fee. Type any quantity or use +/− — extra units are billed as add-ons."
            className="mb-0"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <DeviceQtyField
                label="Kiosks"
                value={deviceQty.kiosk_qty}
                onChange={(v) => setDeviceQty((p) => ({ ...p, kiosk_qty: v }))}
              />
              <DeviceQtyField
                label="POS terminals"
                value={deviceQty.pos_qty}
                onChange={(v) => setDeviceQty((p) => ({ ...p, pos_qty: v }))}
              />
              <DeviceQtyField
                label="KDS screens"
                value={deviceQty.kds_qty}
                onChange={(v) => setDeviceQty((p) => ({ ...p, kds_qty: v }))}
              />
            </div>

            {previewMonthlyCost != null ? (
              <div className="mt-4 rounded-xl border border-orange-200 bg-gradient-to-r from-orange-50 to-white px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-orange-600">
                  Estimated monthly cost
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  ₹{previewMonthlyCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">Per-outlet fee + extra device add-ons</p>
              </div>
            ) : null}
          </FormSectionCard>
        </div>

        <FormSectionCard icon="📦" title="Branch type" desc="Optional settings for special branch types." className="mb-0">
          <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-4">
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
                For inventory storage and stock transfers only. Hidden from customer ordering, POS,
                kiosk, and takeaway.
              </p>
            </div>
          </div>
        </FormSectionCard>

        <div className="sticky bottom-0 z-10 flex justify-end gap-3 rounded-2xl border border-slate-100 bg-white/95 p-4 shadow-lg backdrop-blur">
          <Button variant="outline" className="rounded-xl" asChild>
            <Link to="/restaurant-panel/branches">Cancel</Link>
          </Button>
          <Button
            className="rounded-xl bg-orange-500 px-6 hover:bg-orange-600"
            disabled={saving}
            onClick={() => void handleSubmit()}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Building2 className="mr-2 h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Create branch'}
          </Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBranchForm;
