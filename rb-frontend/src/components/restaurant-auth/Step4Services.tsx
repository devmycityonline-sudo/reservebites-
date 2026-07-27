import OperatingHoursGrid from '@/components/restaurant-auth/OperatingHoursGrid';
import ServiceCard from '@/components/restaurant-auth/ServiceCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { step4Schema } from '@/types/restaurantRegisterForm';
import type { RegisterFormState } from '@/types/restaurantRegisterForm';

const SERVICES = [
  { value: 'dine_in', label: 'Dine In', description: 'Guests dine at your restaurant' },
  { value: 'takeaway', label: 'Takeaway', description: 'Customers pick up their order' },
  { value: 'drive_through', label: 'Drive Thru', description: 'Order without leaving car' },
  { value: 'delivery', label: 'Delivery', description: 'Deliver to their doorstep' },
] as const;

type Step4ServicesProps = {
  form: RegisterFormState;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onBack: () => void;
  onNext: () => void;
};

const Step4Services = ({ form, onChange, onBack, onNext }: Step4ServicesProps) => {
  const toggleService = (value: string) => {
    const next = form.serviceTypes.includes(value)
      ? form.serviceTypes.filter((s) => s !== value)
      : [...form.serviceTypes, value];
    onChange({ serviceTypes: next });
  };

  const canNext = step4Schema.safeParse({
    serviceTypes: form.serviceTypes,
    seatingCapacity: form.seatingCapacity,
    seatingType: form.seatingType,
    deliveryRadiusKm: form.deliveryRadiusKm,
    deliveryType: form.deliveryType,
    operatingHours: form.operatingHours,
  }).success;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">What services do you offer?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Select all that apply — you can update these later</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {SERVICES.map((s) => (
          <ServiceCard
            key={s.value}
            value={s.value}
            label={s.label}
            description={s.description}
            selected={form.serviceTypes.includes(s.value)}
            onToggle={() => toggleService(s.value)}
          />
        ))}
      </div>

      {form.serviceTypes.includes('dine_in') ? (
        <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/50 p-4 transition-all">
          <p className="text-sm font-semibold">Dine In Details</p>
          <div>
            <Label htmlFor="seatingCapacity">Seating Capacity</Label>
            <Input
              id="seatingCapacity"
              inputMode="numeric"
              value={form.seatingCapacity ?? ''}
              onChange={(e) =>
                onChange({ seatingCapacity: e.target.value ? Number(e.target.value) : undefined })
              }
              className="mt-1"
            />
          </div>
          <div>
            <Label>Seating Type</Label>
            <div className="mt-2 flex gap-2">
              {(['indoor', 'outdoor', 'both'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChange({ seatingType: t })}
                  className={cn(
                    'flex-1 rounded-lg border px-2 py-2 text-sm font-medium capitalize',
                    form.seatingType === t
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-white',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {form.serviceTypes.includes('delivery') ? (
        <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/50 p-4 transition-all">
          <p className="text-sm font-semibold">Delivery Details</p>
          <div>
            <Label htmlFor="deliveryRadius">Delivery Radius (km)</Label>
            <Input
              id="deliveryRadius"
              type="number"
              min={0.01}
              max={50}
              step={0.01}
              inputMode="decimal"
              value={form.deliveryRadiusKm ?? ''}
              onChange={(e) =>
                onChange({ deliveryRadiusKm: e.target.value ? Number(e.target.value) : undefined })
              }
              className="mt-1"
            />
          </div>
          <div>
            <Label>Delivery Fleet</Label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              {[
                { value: 'own' as const, label: 'Own Fleet' },
                { value: 'platform' as const, label: 'Platform Handles Delivery' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ deliveryType: opt.value })}
                  className={cn(
                    'flex-1 rounded-lg border px-3 py-2 text-sm font-medium',
                    form.deliveryType === opt.value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-white',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-3">
        <h3 className="text-base font-semibold">Operating Hours</h3>
        <OperatingHoursGrid
          value={form.operatingHours}
          onChange={(operatingHours) => onChange({ operatingHours })}
          sameEveryDay={form.sameHoursEveryDay}
          onSameEveryDayChange={(sameHoursEveryDay) => onChange({ sameHoursEveryDay })}
        />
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

export default Step4Services;
