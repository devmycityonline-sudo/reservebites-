import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';

import CustomerAddressLocationPicker, {
  type CustomerAddressLocationPatch,
} from '@/components/address/CustomerAddressLocationPicker';
import { addressService } from '@/services/addressService';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { getBranchCities } from '@/lib/branchCitiesCache';
import { CITIES_BY_STATE } from '@/constants/indianGeo';
import {
  GEOLOCATION_OPTIONS,
  normalizeGeocodedLocation,
  reverseGeocode,
} from '@/lib/reverseGeocode';
import { validateAddressField, type AddressFieldKey } from '@/lib/addressValidation';
import type { AddressLabel, AddressPayload, CustomerAddress } from '@/types/profile';
import { cn } from '@/lib/utils';

const KNOWN_INDIA_CITIES = Object.values(CITIES_BY_STATE).flat();

export interface AddressFormProps {
  existingAddress?: CustomerAddress | null;
  /** Other saved addresses (used to disable Home/Work when already taken). */
  existingAddresses?: CustomerAddress[];
  defaultChecked?: boolean;
  onSuccess: (address: CustomerAddress) => void;
  onCancel: () => void;
}

type FormState = {
  label: AddressLabel;
  nickname: string;
  house_no: string;
  floor: string;
  building: string;
  landmark: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const LABEL_OPTIONS: { value: AddressLabel; icon: string; text: string }[] = [
  { value: 'home', icon: '🏠', text: 'Home' },
  { value: 'work', icon: '💼', text: 'Work' },
  { value: 'other', icon: '📍', text: 'Other' },
];

const VALIDATED_KEYS: AddressFieldKey[] = [
  'house_no',
  'floor',
  'building',
  'landmark',
  'area',
  'city',
  'state',
  'pincode',
];

function collectFormErrors(form: FormState): FormErrors {
  const next: FormErrors = {};
  for (const key of VALIDATED_KEYS) {
    const msg = validateAddressField(key, form[key]);
    if (msg) next[key] = msg;
  }
  if (form.label === 'other') {
    const nickErr = validateAddressField('nickname', form.nickname);
    if (nickErr) next.nickname = nickErr;
  }
  return next;
}

function allValidatedTouched(label: AddressLabel): Partial<Record<keyof FormState, boolean>> {
  const base = Object.fromEntries(VALIDATED_KEYS.map((key) => [key, true]));
  if (label === 'other') return { ...base, nickname: true };
  return base;
}

const inputClass =
  'w-full border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

function roundCoordinate(value: number | null, decimals = 7): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Number(value.toFixed(decimals));
}

const emptyForm = (existing?: CustomerAddress | null, defaultChecked = false): FormState => ({
  label: existing?.label ?? 'home',
  nickname: existing?.nickname ?? '',
  house_no: existing?.house_no ?? '',
  floor: existing?.floor ?? '',
  building: existing?.building ?? '',
  landmark: existing?.landmark ?? '',
  area: existing?.area ?? '',
  city: existing?.city ?? '',
  state: existing?.state ?? '',
  pincode: existing?.pincode ?? '',
  latitude: existing?.latitude != null ? Number(existing.latitude) : null,
  longitude: existing?.longitude != null ? Number(existing.longitude) : null,
  is_default: existing?.is_default ?? defaultChecked,
});

function FieldLabel({ children, required }: { children: string; required?: boolean }) {
  return (
    <label className="mb-1 block text-xs font-medium text-slate-600">
      {children}
      {required ? <span className="text-red-500"> *</span> : null}
    </label>
  );
}

const AddressForm = ({
  existingAddress,
  existingAddresses = [],
  defaultChecked = false,
  onSuccess,
  onCancel,
}: AddressFormProps) => {
  const isEdit = Boolean(existingAddress);
  const [form, setForm] = useState<FormState>(() => emptyForm(existingAddress, defaultChecked));
  const [errors, setErrors] = useState<FormErrors>(() =>
    existingAddress ? collectFormErrors(emptyForm(existingAddress, defaultChecked)) : {},
  );
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>(() =>
    existingAddress ? allValidatedTouched(existingAddress.label) : {},
  );
  const [locating, setLocating] = useState(false);
  const [locationDone, setLocationDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const takenLabels = new Set(
    existingAddresses
      .filter((a) => !existingAddress || a.id !== existingAddress.id)
      .map((a) => a.label),
  );
  const homeTaken = takenLabels.has('home');
  const workTaken = takenLabels.has('work');

  useEffect(() => {
    const nextForm = emptyForm(existingAddress, defaultChecked);
    // Prefer Other when adding and Home is already taken.
    if (!existingAddress && nextForm.label === 'home' && homeTaken) {
      nextForm.label = workTaken ? 'other' : 'work';
    }
    setForm(nextForm);
    setLocationDone(false);

    if (existingAddress) {
      const nextErrors = collectFormErrors(nextForm);
      setErrors(nextErrors);
      setTouched(allValidatedTouched(nextForm.label));
    } else {
      setErrors({});
      setTouched({});
    }
    // homeTaken/workTaken intentionally omitted — only re-sync when address identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingAddress, defaultChecked]);

  const validateField = (key: AddressFieldKey, value: string): string =>
    validateAddressField(key, value);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'label' && value !== 'other') {
        next.nickname = '';
      }
      return next;
    });
    if (!touched[key] || typeof value !== 'string') return;
    const fieldKey = key as string;
    if (
      fieldKey === 'house_no' ||
      fieldKey === 'building' ||
      fieldKey === 'area' ||
      fieldKey === 'city' ||
      fieldKey === 'state' ||
      fieldKey === 'pincode' ||
      fieldKey === 'floor' ||
      fieldKey === 'landmark' ||
      fieldKey === 'nickname'
    ) {
      if (fieldKey === 'nickname') {
        setErrors((prev) => ({
          ...prev,
          nickname: validateField('nickname', value),
        }));
        return;
      }
      setErrors((prev) => ({
        ...prev,
        [key]: validateField(fieldKey as AddressFieldKey, value),
      }));
    }
  };

  const validateAll = (): FormErrors => collectFormErrors(form);

  const handleBlur = (key: AddressFieldKey) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    if (key === 'nickname' && form.label !== 'other') {
      setErrors((prev) => ({ ...prev, nickname: undefined }));
      return;
    }
    setErrors((prev) => ({ ...prev, [key]: validateField(key, form[key] as string) }));
  };

  const applyLocationPatch = useCallback((patch: CustomerAddressLocationPatch) => {
    setForm((prev) => {
      const next: FormState = {
        ...prev,
        latitude: patch.latitude,
        longitude: patch.longitude,
        area: patch.area?.trim() || prev.area,
        city: patch.city?.trim() || prev.city,
        state: patch.state?.trim() || prev.state,
        pincode: patch.pincode?.replace(/\D/g, '').slice(0, 6) || prev.pincode,
        building: prev.building.trim()
          ? prev.building
          : (patch.buildingHint || '').trim() || prev.building,
      };

      // Same validators as manual entry — map prefill never bypasses rules.
      setTouched((t) => ({
        ...t,
        area: true,
        city: true,
        state: true,
        pincode: true,
        ...(next.building !== prev.building ? { building: true } : {}),
      }));
      setErrors((e) => ({
        ...e,
        area: validateAddressField('area', next.area) || undefined,
        city: validateAddressField('city', next.city) || undefined,
        state: validateAddressField('state', next.state) || undefined,
        pincode: validateAddressField('pincode', next.pincode) || undefined,
        ...(next.building !== prev.building
          ? { building: validateAddressField('building', next.building) || undefined }
          : {}),
      }));

      return next;
    });
    setLocationDone(true);
  }, []);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported');
      return;
    }

    setLocating(true);
    setLocationDone(false);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          const geocoded = await reverseGeocode(lat, lon);
          const branchCities = await getBranchCities().catch(() => [] as string[]);
          const knownCities = [...new Set([...KNOWN_INDIA_CITIES, ...branchCities])];
          const normalized = normalizeGeocodedLocation(geocoded.area, geocoded.city, knownCities);

          applyLocationPatch({
            latitude: roundCoordinate(lat) ?? lat,
            longitude: roundCoordinate(lon) ?? lon,
            area: normalized.area || undefined,
            city: normalized.city || undefined,
            state: geocoded.state || undefined,
            pincode: (geocoded.pincode || '').replace(/\D/g, '').slice(0, 6) || undefined,
          });
          toast.success('Location detected');
        } catch {
          toast.error('Could not fetch address from location');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error('Enable location permission in browser settings');
      },
      { ...GEOLOCATION_OPTIONS, timeout: 15000 },
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateAll();
    setErrors(nextErrors);
    setTouched(allValidatedTouched(form.label));

    if (Object.keys(nextErrors).length > 0) return;

    const payload: AddressPayload = {
      label: form.label,
      nickname: form.label === 'other' ? form.nickname.trim() : '',
      house_no: form.house_no.trim(),
      floor: form.floor.trim(),
      building: form.building.trim(),
      landmark: form.landmark.trim(),
      area: form.area.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      latitude: roundCoordinate(form.latitude),
      longitude: roundCoordinate(form.longitude),
      is_default: form.is_default,
    };

    setSubmitting(true);
    try {
      const saved = isEdit && existingAddress
        ? await addressService.update(existingAddress.id, payload)
        : await addressService.create(payload);
      onSuccess(saved);
    } catch (err) {
      toast.error(getApiErrorMessage(err, isEdit ? 'Failed to update address' : 'Failed to save address'));
    } finally {
      setSubmitting(false);
    }
  };

  const showError = (key: AddressFieldKey) => (touched[key] && errors[key] ? errors[key] : '');

  const fieldInputClass = (key: AddressFieldKey) =>
    cn(inputClass, showError(key) ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-gray-300');

  const selectLabel = (value: AddressLabel) => {
    if (value === 'home' && homeTaken && existingAddress?.label !== 'home') return;
    if (value === 'work' && workTaken && existingAddress?.label !== 'work') return;
    setField('label', value);
    if (value !== 'other') {
      setErrors((prev) => ({ ...prev, nickname: undefined, label: undefined }));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-md p-6 space-y-5" noValidate>
      <div>
        <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Find on map
        </p>
        <CustomerAddressLocationPicker
          latitude={form.latitude}
          longitude={form.longitude}
          onLocationResolved={applyLocationPatch}
        />
      </div>

      <div>
        <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Detect location
        </p>
        <button
          type="button"
          onClick={handleUseLocation}
          disabled={locating}
          className="w-full border-2 border-dashed border-primary/40 rounded-xl py-3 flex items-center justify-center gap-2 text-primary font-medium hover:bg-primary/5 transition disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : locationDone ? (
            <CheckCircle2 className="h-5 w-5 text-green-600" />
          ) : (
            <MapPin className="h-5 w-5" />
          )}
          {locating ? 'Detecting location...' : locationDone ? 'Location detected' : '📍 Use my current location'}
        </button>
      </div>

      <div>
        <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Address details
        </p>
        <div className="space-y-3">
          <div>
            <FieldLabel required>House / Flat / Block No.</FieldLabel>
            <input
              className={fieldInputClass('house_no')}
              placeholder="e.g. 12B, Flat 304"
              value={form.house_no}
              aria-invalid={Boolean(showError('house_no'))}
              onChange={(e) => setField('house_no', e.target.value)}
              onBlur={() => handleBlur('house_no')}
            />
            {showError('house_no') ? (
              <p className="mt-1 text-xs text-red-600">{showError('house_no')}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel>Floor (optional)</FieldLabel>
            <input
              className={fieldInputClass('floor')}
              placeholder="e.g. 3rd Floor"
              value={form.floor}
              aria-invalid={Boolean(showError('floor'))}
              onChange={(e) => setField('floor', e.target.value)}
              onBlur={() => handleBlur('floor')}
            />
            {showError('floor') ? (
              <p className="mt-1 text-xs text-red-600">{showError('floor')}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel required>Building / Society / Street</FieldLabel>
            <input
              className={fieldInputClass('building')}
              placeholder="e.g. Shyam Residency, MG Road"
              value={form.building}
              aria-invalid={Boolean(showError('building'))}
              onChange={(e) => setField('building', e.target.value)}
              onBlur={() => handleBlur('building')}
            />
            {showError('building') ? (
              <p className="mt-1 text-xs text-red-600">{showError('building')}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel>Landmark (optional)</FieldLabel>
            <input
              className={fieldInputClass('landmark')}
              placeholder="e.g. Near D-Mart, Opposite City Mall"
              value={form.landmark}
              aria-invalid={Boolean(showError('landmark'))}
              onChange={(e) => setField('landmark', e.target.value)}
              onBlur={() => handleBlur('landmark')}
            />
            {showError('landmark') ? (
              <p className="mt-1 text-xs text-red-600">{showError('landmark')}</p>
            ) : null}
          </div>

          <div>
            <FieldLabel required>Area / Locality</FieldLabel>
            <input
              className={fieldInputClass('area')}
              placeholder="e.g. Vastrapur, Navrangpura"
              value={form.area}
              aria-invalid={Boolean(showError('area'))}
              onChange={(e) => setField('area', e.target.value)}
              onBlur={() => handleBlur('area')}
            />
            {showError('area') ? (
              <p className="mt-1 text-xs text-red-600">{showError('area')}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>City</FieldLabel>
              <input
                className={fieldInputClass('city')}
                placeholder="e.g. Ahmedabad"
                value={form.city}
                aria-invalid={Boolean(showError('city'))}
                onChange={(e) => setField('city', e.target.value)}
                onBlur={() => handleBlur('city')}
              />
              {showError('city') ? (
                <p className="mt-1 text-xs text-red-600">{showError('city')}</p>
              ) : null}
            </div>
            <div>
              <FieldLabel required>Pincode</FieldLabel>
              <input
                className={fieldInputClass('pincode')}
                placeholder="e.g. 380015"
                value={form.pincode}
                maxLength={6}
                inputMode="numeric"
                aria-invalid={Boolean(showError('pincode'))}
                onChange={(e) => setField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                onBlur={() => handleBlur('pincode')}
              />
              {showError('pincode') ? (
                <p className="mt-1 text-xs text-red-600">{showError('pincode')}</p>
              ) : null}
            </div>
          </div>

          <div>
            <FieldLabel required>State</FieldLabel>
            <input
              className={fieldInputClass('state')}
              placeholder="e.g. Gujarat"
              value={form.state}
              aria-invalid={Boolean(showError('state'))}
              onChange={(e) => setField('state', e.target.value)}
              onBlur={() => handleBlur('state')}
            />
            {showError('state') ? (
              <p className="mt-1 text-xs text-red-600">{showError('state')}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Address type
        </p>
        <div className="flex flex-wrap gap-2">
          {LABEL_OPTIONS.map((opt) => {
            const taken =
              (opt.value === 'home' && homeTaken && existingAddress?.label !== 'home') ||
              (opt.value === 'work' && workTaken && existingAddress?.label !== 'work');
            return (
              <button
                key={opt.value}
                type="button"
                disabled={taken}
                title={
                  taken
                    ? `You already have a ${opt.text} address — edit that one instead`
                    : undefined
                }
                onClick={() => selectLabel(opt.value)}
                className={cn(
                  'rounded-full px-4 py-2 text-sm font-medium border transition',
                  form.label === opt.value
                    ? 'bg-primary text-white border-primary'
                    : taken
                      ? 'border-gray-200 text-gray-400 cursor-not-allowed opacity-60'
                      : 'border-gray-300 text-gray-600 hover:border-primary',
                )}
              >
                {opt.icon} {opt.text}
              </button>
            );
          })}
        </div>
        {(homeTaken || workTaken) && !isEdit ? (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Home and Work are limited to one each. Use Other with a nickname for more places.
          </p>
        ) : null}
        {errors.label ? <p className="mt-1 text-xs text-red-600">{errors.label}</p> : null}

        {form.label === 'other' ? (
          <div className="mt-3">
            <FieldLabel required>Address nickname</FieldLabel>
            <input
              className={fieldInputClass('nickname')}
              placeholder="e.g. Mom's House, Gym, Friend's Place"
              value={form.nickname}
              maxLength={50}
              aria-invalid={Boolean(showError('nickname'))}
              onChange={(e) => setField('nickname', e.target.value)}
              onBlur={() => handleBlur('nickname')}
            />
            {showError('nickname') ? (
              <p className="mt-1 text-xs text-red-600">{showError('nickname')}</p>
            ) : (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Shown in your saved addresses so you can tell Others apart.
              </p>
            )}
          </div>
        ) : null}
      </div>

      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={form.is_default}
          onChange={(e) => setField('is_default', e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30"
        />
        Save as my default delivery address
      </label>

      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-gray-300 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          {submitting ? 'Saving...' : isEdit ? 'Update Address' : 'Save Address'}
        </button>
      </div>
    </form>
  );
};

export default AddressForm;
