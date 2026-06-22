import CuisineChips from '@/components/restaurant-auth/CuisineChips';
import PricePills from '@/components/restaurant-auth/PricePills';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { step2Schema } from '@/types/restaurantRegisterForm';
import type { OutletType, RegisterFormState } from '@/types/restaurantRegisterForm';

type Step2RestaurantInfoProps = {
  form: RegisterFormState;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onBack: () => void;
  onNext: () => void;
};

const OUTLET_OPTIONS: { value: OutletType; label: string; emoji: string }[] = [
  { value: 'pure_veg', label: 'Pure Veg', emoji: '🌱' },
  { value: 'non_veg', label: 'Non-Veg', emoji: '🍖' },
  { value: 'both', label: 'Both', emoji: '🍽' },
];

const Step2RestaurantInfo = ({ form, onChange, onBack, onNext }: Step2RestaurantInfoProps) => {
  const canNext = step2Schema.safeParse({
    restaurantName: form.restaurantName,
    outletType: form.outletType,
    cuisineTypes: form.cuisineTypes,
    description: form.description,
    avgCostForTwo: form.avgCostForTwo,
    priceRange: form.priceRange,
  }).success;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Tell us about your restaurant</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Basic details that customers will see on your listing
        </p>
      </div>

      <div>
        <Label htmlFor="restaurantName">Restaurant Name</Label>
        <Input
          id="restaurantName"
          value={form.restaurantName}
          onChange={(e) => onChange({ restaurantName: e.target.value })}
          className="mt-1"
        />
      </div>

      <div>
        <Label>Outlet Type</Label>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {OUTLET_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange({ outletType: opt.value })}
              className={cn(
                'rounded-xl border px-2 py-3 text-sm font-semibold transition-all duration-200',
                form.outletType === opt.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-white hover:border-primary/40',
              )}
            >
              {opt.emoji} {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Cuisine Types</Label>
        <div className="mt-2">
          <CuisineChips value={form.cuisineTypes} onChange={(cuisineTypes) => onChange({ cuisineTypes })} />
        </div>
      </div>

      <div>
        <Label htmlFor="description">Description</Label>
        <div className="relative mt-1">
          <Textarea
            id="description"
            rows={4}
            maxLength={500}
            value={form.description}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder="What makes your restaurant special? Describe your cuisine, ambience, or specialty dishes..."
          />
          <span className="absolute bottom-2 right-3 text-xs text-muted-foreground">
            {form.description.length}/500
          </span>
        </div>
      </div>

      <div>
        <Label htmlFor="avgCost">Average Cost for Two</Label>
        <div className="relative mt-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
          <Input
            id="avgCost"
            inputMode="numeric"
            placeholder="e.g. 400"
            value={form.avgCostForTwo ?? ''}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '');
              onChange({ avgCostForTwo: v ? Number(v) : undefined });
            }}
            className="pl-8"
          />
        </div>
      </div>

      <div>
        <Label>Price Range</Label>
        <div className="mt-2">
          <PricePills value={form.priceRange} onChange={(priceRange) => onChange({ priceRange })} />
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

export default Step2RestaurantInfo;
