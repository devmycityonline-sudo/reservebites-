import { useEffect, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { INDIAN_STATES } from '@/constants/indianStates';
import { lookupIndiaPincode } from '@/lib/indiaPincodeLookup';
import { step3Schema } from '@/types/restaurantRegisterForm';
import type { RegisterFormState } from '@/types/restaurantRegisterForm';

type Step3LocationProps = {
  form: RegisterFormState;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onBack: () => void;
  onNext: () => void;
};

const Step3Location = ({ form, onChange, onBack, onNext }: Step3LocationProps) => {
  const [pinLoading, setPinLoading] = useState(false);

  useEffect(() => {
    if (!/^\d{6}$/.test(form.pincode)) return;
    let cancelled = false;
    const fetchPin = async () => {
      setPinLoading(true);
      try {
        const status = await lookupIndiaPincode(form.pincode);
        if (!cancelled && status.ok) {
          onChange({
            city: status.result.city || form.city,
            state: status.result.stateCanonical || status.result.state || form.state,
          });
        }
      } finally {
        if (!cancelled) setPinLoading(false);
      }
    };
    void fetchPin();
    return () => {
      cancelled = true;
    };
  }, [form.pincode]);

  const canNext = step3Schema.safeParse({
    addressLine1: form.addressLine1,
    locality: form.locality,
    city: form.city,
    state: form.state,
    pincode: form.pincode,
  }).success;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Where is your restaurant located?</h2>
        <p className="mt-1 text-sm text-muted-foreground">This will be your primary outlet address</p>
      </div>

      <div>
        <Label htmlFor="addressLine1">Address Line 1</Label>
        <Input
          id="addressLine1"
          value={form.addressLine1}
          onChange={(e) => onChange({ addressLine1: e.target.value })}
          placeholder="Building / shop name + street"
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor="addressLine2">Address Line 2 (optional)</Label>
        <Input
          id="addressLine2"
          value={form.addressLine2}
          onChange={(e) => onChange({ addressLine2: e.target.value })}
          placeholder="Landmark, area"
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor="locality">Locality / Area</Label>
        <Input
          id="locality"
          value={form.locality}
          onChange={(e) => onChange({ locality: e.target.value })}
          placeholder="e.g. Navrangpura, Satellite"
          className="mt-1"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="city">City</Label>
          <Input id="city" value={form.city} onChange={(e) => onChange({ city: e.target.value })} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="pincode">Pincode</Label>
          <div className="relative mt-1">
            <Input
              id="pincode"
              inputMode="numeric"
              maxLength={6}
              value={form.pincode}
              onChange={(e) => onChange({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            />
            {pinLoading ? (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : null}
          </div>
        </div>
      </div>

      <div>
        <Label>State</Label>
        <Select value={form.state} onValueChange={(state) => onChange({ state })}>
          <SelectTrigger className="mt-1">
            <SelectValue placeholder="Select state" />
          </SelectTrigger>
          <SelectContent>
            {INDIAN_STATES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="mapsLink">Google Maps Link (optional)</Label>
        <div className="relative mt-1">
          <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="mapsLink"
            value={form.mapsLink}
            onChange={(e) => onChange({ mapsLink: e.target.value })}
            placeholder="Paste your Google Maps location link"
            className="pl-10"
          />
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" className="ml-auto bg-primary hover:bg-primary/90" disabled={!canNext} onClick={onNext}>
          Next
        </Button>
      </div>
    </div>
  );
};

export default Step3Location;
