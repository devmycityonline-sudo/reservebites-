import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import DayWiseSlotHoursGrid from '@/components/restaurant-register/DayWiseSlotHoursGrid';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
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
  delivery_radius_km: null,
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
          delivery_radius_km: branch.delivery_radius_km ?? null,
          operating_hours: normalizeFlexibleOperatingHours(branch.operating_hours),
          is_active: branch.is_active,
          is_warehouse: branch.is_warehouse ?? false,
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
      <div className="mx-auto max-w-3xl space-y-6">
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
            <h1 className="text-2xl font-bold text-slate-800">
              {isEdit ? 'Edit branch' : 'Add branch'}
            </h1>
          </div>
        </div>

        <div className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          <div>
            <Label>Branch name *</Label>
            <Input
              className="mt-1.5"
              value={form.name || ''}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Satellite Branch"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Address line 1</Label>
              <Input
                className="mt-1.5"
                value={form.address_line1 || ''}
                onChange={(e) => setForm((p) => ({ ...p, address_line1: e.target.value }))}
              />
            </div>
            <div>
              <Label>Address line 2</Label>
              <Input
                className="mt-1.5"
                value={form.address_line2 || ''}
                onChange={(e) => setForm((p) => ({ ...p, address_line2: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>City</Label>
              <Input
                className="mt-1.5"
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
                <SelectTrigger className="mt-1.5">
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
                className="mt-1.5"
                value={form.pincode || ''}
                onChange={(e) => setForm((p) => ({ ...p, pincode: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Phone</Label>
              <Input
                className="mt-1.5"
                value={form.phone || ''}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                className="mt-1.5"
                value={form.email || ''}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <Label>Google Maps link</Label>
            <Input
              className="mt-1.5"
              value={form.google_maps_link || ''}
              onChange={(e) => setForm((p) => ({ ...p, google_maps_link: e.target.value }))}
            />
          </div>

          <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4 space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-800">Delivery geofence</p>
              <p className="text-xs text-muted-foreground mt-1">
                Set branch coordinates and radius for delivery range checks. Leave blank to use city matching only.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Latitude</Label>
                <Input
                  type="number"
                  step="any"
                  className="mt-1.5"
                  value={form.latitude ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      latitude: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div>
                <Label>Longitude</Label>
                <Input
                  type="number"
                  step="any"
                  className="mt-1.5"
                  value={form.longitude ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      longitude: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div>
                <Label>Delivery radius (km)</Label>
                <Input
                  type="number"
                  min={1}
                  className="mt-1.5"
                  placeholder="7"
                  value={form.delivery_radius_km ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      delivery_radius_km: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <DayWiseSlotHoursGrid
            value={form.operating_hours}
            onChange={(operating_hours) => {
              setForm((p) => ({ ...p, operating_hours }));
              setHoursError('');
            }}
            error={hoursError}
          />

          <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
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
                Use for inventory storage and stock transfers only. Warehouse branches are hidden from
                customer ordering, POS, kiosk, and takeaway flows.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" className="rounded-xl" asChild>
            <Link to="/restaurant-panel/branches">Cancel</Link>
          </Button>
          <Button
            className="rounded-xl bg-orange-500 hover:bg-orange-600"
            disabled={saving}
            onClick={() => void handleSubmit()}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isEdit ? 'Save changes' : 'Create branch'}
          </Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBranchForm;
