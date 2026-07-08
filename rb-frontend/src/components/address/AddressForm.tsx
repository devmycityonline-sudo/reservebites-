import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin } from 'lucide-react';
import { toast } from 'sonner';

import { addressService } from '@/services/addressService';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { getBranchCities } from '@/lib/branchCitiesCache';
import { CITIES_BY_STATE } from '@/constants/indianGeo';
import {
  GEOLOCATION_OPTIONS,
  normalizeGeocodedLocation,
  reverseGeocode,
} from '@/lib/reverseGeocode';
import type { AddressLabel, AddressPayload, CustomerAddress } from '@/types/profile';
import { cn } from '@/lib/utils';

const KNOWN_INDIA_CITIES = Object.values(CITIES_BY_STATE).flat();

export interface AddressFormProps {
  existingAddress?: CustomerAddress | null;
  defaultChecked?: boolean;
  onSuccess: (address: CustomerAddress) => void;
  onCancel: () => void;
}

type FormState = {
  label: AddressLabel;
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

const inputClass =
  'w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

function roundCoordinate(value: number | null, decimals = 7): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Number(value.toFixed(decimals));
}

const emptyForm = (existing?: CustomerAddress | null, defaultChecked = false): FormState => ({
  label: existing?.label ?? 'home',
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

const AddressForm = ({ existingAddress, defaultChecked = false, onSuccess, onCancel }: AddressFormProps) => {
  const isEdit = Boolean(existingAddress);
  const [form, setForm] = useState<FormState>(() => emptyForm(existingAddress, defaultChecked));
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [locating, setLocating] = useState(false);
  const [locationDone, setLocationDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(emptyForm(existingAddress, defaultChecked));
    setErrors({});
    setTouched({});
    setLocationDone(false);
  }, [existingAddress, defaultChecked]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (touched[key]) {
      setErrors((prev) => ({ ...prev, [key]: validateField(key, value as FormState[keyof FormState]) }));
    }
  };

  const validateField = (key: keyof FormState, value: FormState[keyof FormState]): string => {
    if (key === 'house_no' && !String(value).trim()) return 'House / flat number is required';
    if (key === 'building' && !String(value).trim()) return 'Building / street is required';
    if (key === 'area' && !String(value).trim()) return 'Area is required';
    if (key === 'city' && !String(value).trim()) return 'City is required';
    if (key === 'state' && !String(value).trim()) return 'State is required';
    if (key === 'pincode') {
      const pin = String(value).trim();
      if (!/^\d{6}$/.test(pin)) return 'Must be 6 digits';
    }
    return '';
  };

  const validateAll = (): FormErrors => {
    const next: FormErrors = {};
    (['house_no', 'building', 'area', 'city', 'state', 'pincode'] as const).forEach((key) => {
      const msg = validateField(key, form[key]);
      if (msg) next[key] = msg;
    });
    return next;
  };

  const handleBlur = (key: keyof FormState) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    setErrors((prev) => ({ ...prev, [key]: validateField(key, form[key]) }));
  };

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

          setForm((prev) => ({
            ...prev,
            area: normalized.area || prev.area,
            city: normalized.city || prev.city,
            state: geocoded.state || prev.state,
            pincode: (geocoded.pincode || prev.pincode).slice(0, 6),
            latitude: roundCoordinate(lat),
            longitude: roundCoordinate(lon),
          }));
          setLocationDone(true);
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
    setTouched({
      house_no: true,
      building: true,
      area: true,
      city: true,
      state: true,
      pincode: true,
    });

    if (Object.keys(nextErrors).length > 0) return;

    const payload: AddressPayload = {
      label: form.label,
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

  const showError = (key: keyof FormState) => (touched[key] && errors[key] ? errors[key] : '');

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-md p-6 space-y-5">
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
            <input
              className={inputClass}
              placeholder="House / Flat / Block No. * e.g. 12B, Flat 304"
              value={form.house_no}
              onChange={(e) => setField('house_no', e.target.value)}
              onBlur={() => handleBlur('house_no')}
            />
            {showError('house_no') && <p className="text-xs text-red-500 mt-1">{showError('house_no')}</p>}
          </div>

          <input
            className={inputClass}
            placeholder="Floor (optional) e.g. 3rd Floor"
            value={form.floor}
            onChange={(e) => setField('floor', e.target.value)}
          />

          <div>
            <input
              className={inputClass}
              placeholder="Building / Society / Street * e.g. Shyam Residency, MG Road"
              value={form.building}
              onChange={(e) => setField('building', e.target.value)}
              onBlur={() => handleBlur('building')}
            />
            {showError('building') && <p className="text-xs text-red-500 mt-1">{showError('building')}</p>}
          </div>

          <input
            className={inputClass}
            placeholder="Landmark (optional) e.g. Near D-Mart, Opposite City Mall"
            value={form.landmark}
            onChange={(e) => setField('landmark', e.target.value)}
          />

          <div>
            <input
              className={inputClass}
              placeholder="Area / Locality * e.g. Vastrapur, Navrangpura"
              value={form.area}
              onChange={(e) => setField('area', e.target.value)}
              onBlur={() => handleBlur('area')}
            />
            {showError('area') && <p className="text-xs text-red-500 mt-1">{showError('area')}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <input
                className={inputClass}
                placeholder="City * Ahmedabad"
                value={form.city}
                onChange={(e) => setField('city', e.target.value)}
                onBlur={() => handleBlur('city')}
              />
              {showError('city') && <p className="text-xs text-red-500 mt-1">{showError('city')}</p>}
            </div>
            <div>
              <input
                className={inputClass}
                placeholder="Pincode * 380015"
                value={form.pincode}
                maxLength={6}
                inputMode="numeric"
                onChange={(e) => setField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                onBlur={() => handleBlur('pincode')}
              />
              {showError('pincode') && <p className="text-xs text-red-500 mt-1">{showError('pincode')}</p>}
            </div>
          </div>

          <div>
            <input
              className={inputClass}
              placeholder="State * Gujarat"
              value={form.state}
              onChange={(e) => setField('state', e.target.value)}
              onBlur={() => handleBlur('state')}
            />
            {showError('state') && <p className="text-xs text-red-500 mt-1">{showError('state')}</p>}
          </div>
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Address type
        </p>
        <div className="flex flex-wrap gap-2">
          {LABEL_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setField('label', opt.value)}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-medium border transition',
                form.label === opt.value
                  ? 'bg-primary text-white border-primary'
                  : 'border-gray-300 text-gray-600 hover:border-primary',
              )}
            >
              {opt.icon} {opt.text}
            </button>
          ))}
        </div>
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
