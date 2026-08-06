import { useEffect, useRef, useState } from 'react';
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
import {
  lookupIndiaPincode,
  looksLikeCountryName,
  PINCODE_CITY_STATE_MANUAL_MSG,
  pincodeStateMismatchMessage,
  statesMatch,
} from '@/lib/indiaPincodeLookup';
import {
  formatWalkInPhoneError,
  isValidWalkInIndianMobile,
  normalizeIndianMobileDigits,
} from '@/lib/validatePhone';
import { cn } from '@/lib/utils';
import {
  createBranch,
  getBranches,
  getMyRestaurants,
  updateBranch,
} from '@/services/restaurantService';
import {
  clearOwnerBranchDraft,
  loadOwnerBranchDraft,
  saveOwnerBranchDraft,
} from '@/utils/ownerBranchDraftStorage';
import { mapsLinkForCoords, olaGeocodeAddress } from '@/lib/olaMaps';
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
  { id: 'address_map', label: 'Address & Map' },
  { id: 'hours', label: 'Hours' },
  { id: 'review', label: 'Review' },
] as const;

type StepId = (typeof STEPS)[number]['id'];

/** Inline field errors for the multi-step branch form (extensible by key). */
type FieldErrors = {
  name?: string;
  phone?: string;
  address_line1?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  location?: string;
  hours?: string;
};

const BASICS_ERROR_KEYS = ['name', 'phone'] as const satisfies readonly (keyof FieldErrors)[];
const ADDRESS_MAP_ERROR_KEYS = [
  'address_line1',
  'locality',
  'city',
  'state',
  'pincode',
  'location',
] as const satisfies readonly (keyof FieldErrors)[];

const emptyForm = (): BranchFormState => ({
  name: '',
  address_line1: '',
  address_line2: '',
  locality: '',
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

function omitFieldErrors(
  prev: FieldErrors,
  keys: readonly (keyof FieldErrors)[],
): FieldErrors {
  const next = { ...prev };
  for (const key of keys) {
    delete next[key];
  }
  return next;
}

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
  const [areaLabel, setAreaLabel] = useState('');
  const [areaSubtext, setAreaSubtext] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pinLoading, setPinLoading] = useState(false);
  const [pinLookupWarning, setPinLookupWarning] = useState('');
  /** Skip persisting until initial load/restore finishes (avoids wiping a draft with emptyForm). */
  const draftReady = useRef(false);
  /** Last successful postal lookup for the current 6-digit pin (used for cross-check). */
  const lastPinLookup = useRef<{ pin: string; city: string; state: string } | null>(null);
  /** Only forward-geocode the map when the user typed the pincode (not map autofill). */
  const pinTypedByUserRef = useRef(false);

  const step = STEPS[stepIndex];

  const clearFieldError = (key: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    const pin = (form.pincode || '').trim();
    if (!/^\d{6}$/.test(pin)) {
      lastPinLookup.current = null;
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setPinLoading(true);
        setPinLookupWarning('');
        const status = await lookupIndiaPincode(pin);
        if (cancelled) return;
        setPinLoading(false);
        if (!status.ok) {
          lastPinLookup.current = null;
          // Clear stale city/state so leftover values aren't mistaken for this pin.
          setForm((prev) => ({ ...prev, city: '', state: '' }));
          if (status.reason === 'not_found') {
            setFieldErrors((prev) => ({
              ...prev,
              pincode: 'No Indian Post office found for this pincode',
              city: PINCODE_CITY_STATE_MANUAL_MSG,
              state: PINCODE_CITY_STATE_MANUAL_MSG,
            }));
          } else if (status.reason === 'unavailable') {
            setFieldErrors((prev) => {
              const next = { ...prev };
              delete next.pincode;
              next.city = PINCODE_CITY_STATE_MANUAL_MSG;
              next.state = PINCODE_CITY_STATE_MANUAL_MSG;
              return next;
            });
            setPinLookupWarning(
              'Could not verify pincode against postal records right now — please enter City/State manually.',
            );
          }
          return;
        }
        const { result } = status;
        const nextCity = (result.city || '').trim();
        const nextState = (result.stateCanonical || result.state || '').trim();
        lastPinLookup.current = {
          pin: result.pincode,
          city: nextCity,
          state: nextState,
        };
        setForm((prev) => ({
          ...prev,
          // Never keep prev.city/state when lookup did not resolve them.
          city: nextCity,
          state: nextState,
          pincode: result.pincode,
        }));
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.pincode;
          if (nextCity) delete next.city;
          else next.city = PINCODE_CITY_STATE_MANUAL_MSG;
          if (nextState) delete next.state;
          else next.state = PINCODE_CITY_STATE_MANUAL_MSG;
          return next;
        });
        if (!nextCity || !nextState) {
          setPinLookupWarning(PINCODE_CITY_STATE_MANUAL_MSG);
        }

        // Forward-geocode pin → move map pin only when the user typed the pin
        // (avoids map→pincode→geocode feedback that jumps a precise pin).
        if (!pinTypedByUserRef.current) return;
        pinTypedByUserRef.current = false;
        const geocodeQuery = [nextCity, nextState, pin, 'India'].filter(Boolean).join(', ');
        try {
          const coords = await olaGeocodeAddress(geocodeQuery);
          if (cancelled || !coords) return;
          setForm((prev) => ({
            ...prev,
            latitude: coords.lat,
            longitude: coords.lng,
            google_maps_link: mapsLinkForCoords(coords.lat, coords.lng),
          }));
          setFieldErrors((prev) => {
            if (!prev.location) return prev;
            const next = { ...prev };
            delete next.location;
            return next;
          });
        } catch {
          /* pin city/state already applied; leave map as-is */
        }
      })();
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [form.pincode]);

  useEffect(() => {
    const run = async () => {
      draftReady.current = false;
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
          const draft = loadOwnerBranchDraft(restaurant.id);
          if (draft?.form) {
            setForm({
              ...emptyForm(),
              ...draft.form,
              operating_hours: normalizeFlexibleOperatingHours(draft.form.operating_hours),
            });
            setStepIndex(
              Number.isFinite(draft.stepIndex)
                ? Math.min(Math.max(0, draft.stepIndex), STEPS.length - 1)
                : 0,
            );
            setAreaLabel(draft.areaLabel || '');
            setAreaSubtext(draft.areaSubtext || '');
          } else {
            setForm(emptyForm());
            setStepIndex(0);
            setAreaLabel('');
            setAreaSubtext('');
          }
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
          locality: branch.locality || '',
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
        draftReady.current = true;
      }
    };

    void run();
  }, [branchId, isEdit, navigate, ownerPanel?.restaurantId]);

  // Persist Add Branch draft (scoped per restaurant) as the user fills steps.
  useEffect(() => {
    if (isEdit || !restaurantId || loading || !draftReady.current) return;
    const timer = window.setTimeout(() => {
      saveOwnerBranchDraft(restaurantId, {
        form,
        stepIndex,
        areaLabel,
        areaSubtext,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [isEdit, restaurantId, loading, form, stepIndex, areaLabel, areaSubtext]);

  const validateHours = (): boolean => {
    const hasOpenDay = DAYS.some((day) => dayHasOpenFlexibleSlot(form.operating_hours[day.key]));
    if (!hasOpenDay) {
      setFieldErrors((prev) => ({
        ...prev,
        hours: 'At least one day must be open with a time slot',
      }));
      return false;
    }
    const scheduleError = validateFlexibleOperatingHours(form.operating_hours);
    if (scheduleError) {
      // Slot-level inline errors (incl. cross-day overnight) are shown in the grid —
      // avoid a duplicate long message at the bottom of the whole week.
      clearFieldError('hours');
      return false;
    }
    clearFieldError('hours');
    return true;
  };

  const validateBasicsStep = (): boolean => {
    const next: FieldErrors = {};
    if (!form.name?.trim()) {
      next.name = 'Branch name is required';
    }
    const phone = (form.phone || '').trim();
    if (phone && !isValidWalkInIndianMobile(phone)) {
      next.phone = formatWalkInPhoneError();
    }
    setFieldErrors((prev) => ({ ...omitFieldErrors(prev, BASICS_ERROR_KEYS), ...next }));
    return Object.keys(next).length === 0;
  };

  const validateAddressMapStep = (): boolean => {
    const next: FieldErrors = {};
    if (form.latitude == null || form.longitude == null) {
      next.location = 'Please set your branch location on the map';
    }
    if (!(form.address_line1 || '').trim()) {
      next.address_line1 = 'Address line 1 is required';
    }
    const locality = (form.locality || '').trim();
    if (!locality) {
      next.locality = 'Area / locality is required';
    } else if (!/^[a-zA-Z0-9\s\-,\.]+$/.test(locality)) {
      next.locality =
        'Area / locality may only contain letters, numbers, spaces, hyphens, commas, and periods';
    }
    if (!(form.city || '').trim()) {
      next.city = 'City is required';
    } else if (looksLikeCountryName(form.city)) {
      next.city = 'That looks like a country name — please enter an Indian city';
    }
    if (!(form.state || '').trim()) {
      next.state = 'State is required';
    }
    const pin = (form.pincode || '').trim();
    if (!/^\d{6}$/.test(pin)) {
      next.pincode = 'Pincode must be exactly 6 digits';
    } else {
      const lookup = lastPinLookup.current;
      if (lookup && lookup.pin === pin && form.state && !statesMatch(lookup.state, form.state)) {
        next.pincode = pincodeStateMismatchMessage(lookup.state, form.state);
      } else if (fieldErrors.pincode && fieldErrors.pincode.startsWith('No Indian Post')) {
        next.pincode = fieldErrors.pincode;
      }
    }
    setFieldErrors((prev) => ({ ...omitFieldErrors(prev, ADDRESS_MAP_ERROR_KEYS), ...next }));
    return Object.keys(next).length === 0;
  };

  const validateStep = (id: StepId): boolean => {
    if (id === 'basics') return validateBasicsStep();
    if (id === 'address_map') return validateAddressMapStep();
    if (id === 'hours') return validateHours();
    if (id === 'review') {
      return validateBasicsStep() && validateAddressMapStep() && validateHours();
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step.id)) {
      toast.error('Please fix the errors below');
      return;
    }
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setStepIndex((i) => Math.max(i - 1, 0));
  };

  const handleSubmit = async () => {
    if (!restaurantId) return;

    if (!validateBasicsStep()) {
      setStepIndex(0);
      toast.error('Please fix the errors below');
      return;
    }
    if (!validateAddressMapStep()) {
      setStepIndex(1);
      toast.error('Please fix the errors below');
      return;
    }
    if (!validateHours()) {
      setStepIndex(2);
      toast.error('Please fix the errors below');
      return;
    }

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
        clearOwnerBranchDraft(restaurantId);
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
                  else if (i === stepIndex + 1) {
                    if (!validateStep(step.id)) {
                      toast.error('Please fix the errors below');
                      return;
                    }
                    setStepIndex(i);
                  }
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
                className={cn(inputClass, fieldErrors.name && 'border-red-400')}
                value={form.name || ''}
                onChange={(e) => {
                  setForm((p) => ({ ...p, name: e.target.value }));
                  clearFieldError('name');
                }}
                placeholder="e.g. Satellite Branch"
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.name)}
              />
              {fieldErrors.name ? (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
              ) : null}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Phone</Label>
                <Input
                  className={cn(inputClass, fieldErrors.phone && 'border-red-400')}
                  value={form.phone || ''}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit mobile (optional)"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  onChange={(e) => {
                    const next = normalizeIndianMobileDigits(e.target.value).slice(0, 10);
                    setForm((p) => ({ ...p, phone: next }));
                    if (!next) {
                      clearFieldError('phone');
                    } else if (!isValidWalkInIndianMobile(next)) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        phone: formatWalkInPhoneError(),
                      }));
                    } else {
                      clearFieldError('phone');
                    }
                  }}
                />
                {fieldErrors.phone ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">Optional outlet contact number</p>
                )}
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

        {step.id === 'address_map' ? (
          <FormSectionCard
            icon="📍"
            title="Address & Map"
            desc="Enter the postal address, then set the branch pin on the map."
            className="mb-0"
          >
            <div className="grid gap-4">
              <p className="text-sm font-semibold text-slate-900">Postal address</p>
              <div>
                <Label>Address line 1 *</Label>
                <Input
                  className={cn(inputClass, fieldErrors.address_line1 && 'border-red-400')}
                  value={form.address_line1 || ''}
                  autoComplete="off"
                  onChange={(e) => {
                    setForm((p) => ({ ...p, address_line1: e.target.value }));
                    clearFieldError('address_line1');
                  }}
                  placeholder="Street, building, area"
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.address_line1)}
                />
                {fieldErrors.address_line1 ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.address_line1}</p>
                ) : null}
              </div>
              <div>
                <Label>Address line 2</Label>
                <Input
                  className={inputClass}
                  value={form.address_line2 || ''}
                  autoComplete="off"
                  onChange={(e) => setForm((p) => ({ ...p, address_line2: e.target.value }))}
                  placeholder="Landmark (optional)"
                />
              </div>
              <div>
                <Label>Area / locality *</Label>
                <Input
                  className={cn(inputClass, fieldErrors.locality && 'border-red-400')}
                  value={form.locality || ''}
                  autoComplete="off"
                  onChange={(e) => {
                    setForm((p) => ({ ...p, locality: e.target.value }));
                    clearFieldError('locality');
                  }}
                  placeholder="e.g. Adajan, Vesu, Satellite"
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.locality)}
                />
                {fieldErrors.locality ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.locality}</p>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label>City *</Label>
                  <Input
                    className={cn(inputClass, fieldErrors.city && 'border-red-400')}
                    value={form.city || ''}
                    autoComplete="off"
                    onChange={(e) => {
                      const next = e.target.value;
                      setForm((p) => ({ ...p, city: next }));
                      if (looksLikeCountryName(next)) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          city: 'That looks like a country name — please enter an Indian city',
                        }));
                      } else {
                        clearFieldError('city');
                      }
                    }}
                    placeholder="Filled from pincode"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.city)}
                  />
                  {fieldErrors.city ? (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.city}</p>
                  ) : null}
                </div>
                <div>
                  <Label>State *</Label>
                  <Select
                    value={form.state || ''}
                    onValueChange={(v) => {
                      setForm((p) => ({ ...p, state: v }));
                      clearFieldError('state');
                      const lookup = lastPinLookup.current;
                      const pin = (form.pincode || '').trim();
                      if (lookup && lookup.pin === pin && !statesMatch(lookup.state, v)) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          pincode: pincodeStateMismatchMessage(lookup.state, v),
                        }));
                      } else if (lookup && lookup.pin === pin) {
                        clearFieldError('pincode');
                      }
                    }}
                  >
                    <SelectTrigger
                      className={cn(inputClass, fieldErrors.state && 'border-red-400')}
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.state)}
                      autoComplete="off"
                    >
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
                  {fieldErrors.state ? (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.state}</p>
                  ) : null}
                </div>
                <div>
                  <Label>Pincode *</Label>
                  <div className="relative">
                    <Input
                      className={cn(inputClass, fieldErrors.pincode && 'border-red-400')}
                      value={form.pincode || ''}
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="off"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.pincode)}
                      onChange={(e) => {
                        const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                        pinTypedByUserRef.current = true;
                        setForm((p) => ({ ...p, pincode: next }));
                        clearFieldError('pincode');
                        setPinLookupWarning('');
                      }}
                      placeholder="6-digit PIN"
                    />
                    {pinLoading ? (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                    ) : null}
                  </div>
                  {fieldErrors.pincode ? (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.pincode}</p>
                  ) : pinLookupWarning ? (
                    <p className="mt-1 text-xs text-amber-700">{pinLookupWarning}</p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      City, state, and map pin update from this pincode
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-6">
              <p className="mb-4 text-sm font-semibold text-slate-900">Map & delivery area</p>
              <BranchLocationPicker
                value={{
                  latitude: form.latitude,
                  longitude: form.longitude,
                  delivery_radius_km: form.delivery_radius_km,
                  google_maps_link: form.google_maps_link || '',
                  city: form.city,
                  state: form.state,
                  pincode: form.pincode,
                  address_line1: form.address_line1,
                  locality: form.locality,
                }}
                areaLabel={areaLabel}
                areaSubtext={areaSubtext}
                locationError={fieldErrors.location}
                onChange={(patch) => {
                  if (patch.areaLabel) setAreaLabel(patch.areaLabel);
                  if (patch.areaSubtext) setAreaSubtext(patch.areaSubtext);
                  if (patch.pincode != null) {
                    pinTypedByUserRef.current = false;
                  }
                  setForm((p) => ({
                    ...p,
                    latitude: patch.latitude ?? p.latitude,
                    longitude: patch.longitude ?? p.longitude,
                    delivery_radius_km: patch.delivery_radius_km ?? p.delivery_radius_km,
                    google_maps_link: patch.google_maps_link ?? p.google_maps_link,
                    city: patch.city ?? p.city,
                    state: patch.state ?? p.state,
                    pincode: patch.pincode ?? p.pincode,
                    address_line1: patch.address_line1 ?? p.address_line1,
                    locality: patch.locality ?? p.locality,
                  }));
                  if (patch.latitude != null && patch.longitude != null) {
                    clearFieldError('location');
                  }
                  if (patch.locality) clearFieldError('locality');
                  if (patch.city) clearFieldError('city');
                  if (patch.state) clearFieldError('state');
                  if (patch.pincode) clearFieldError('pincode');
                  if (patch.address_line1) clearFieldError('address_line1');
                }}
              />
            </div>
          </FormSectionCard>
        ) : null}

        {step.id === 'hours' ? (
          <FormSectionCard
            icon="🕐"
            title="Operating hours"
            desc="When this branch accepts orders. At least one open day with a time slot is required."
            className="mb-0"
          >
            <DayWiseSlotHoursGrid
              value={form.operating_hours}
              onChange={(operating_hours) => {
                setForm((p) => ({ ...p, operating_hours }));
                clearFieldError('hours');
              }}
              error={fieldErrors.hours}
              required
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
                  {[form.address_line1, form.locality, form.city, form.state, form.pincode]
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
          <Button
            variant="outline"
            className="rounded-xl"
            type="button"
            onClick={() => {
              if (!isEdit && restaurantId) {
                clearOwnerBranchDraft(restaurantId);
              }
              navigate('/restaurant-panel/branches');
            }}
          >
            Cancel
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
