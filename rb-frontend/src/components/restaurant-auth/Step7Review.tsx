import ReviewSectionCard from '@/components/restaurant-auth/ReviewSectionCard';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DAYS } from '@/types/restaurantRegister';
import { step7Schema } from '@/types/restaurantRegisterForm';
import type { RegisterFormState } from '@/types/restaurantRegisterForm';

type Step7ReviewProps = {
  form: RegisterFormState;
  onChange: (patch: Partial<RegisterFormState>) => void;
  onBack: () => void;
  onEditStep: (step: number) => void;
  onSubmit: () => void;
  submitting: boolean;
};

const outletLabel: Record<string, string> = {
  pure_veg: 'Pure Veg',
  non_veg: 'Non-Veg',
  both: 'Both',
};

const Step7Review = ({ form, onChange, onBack, onEditStep, onSubmit, submitting }: Step7ReviewProps) => {
  const openDays = DAYS.filter((d) => form.operatingHours[d.key].is_open);
  const hoursSummary =
    openDays.length > 0
      ? `${openDays.map((d) => d.label).join(', ')} · ${form.operatingHours[openDays[0].key].open}–${form.operatingHours[openDays[0].key].close}`
      : 'No hours set';

  const canSubmit = step7Schema.safeParse({
    confirmAccurate: form.confirmAccurate,
    agreeTerms: form.agreeTerms,
  }).success;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Review your details</h2>
        <p className="mt-1 text-sm text-muted-foreground">Please verify everything before submitting</p>
      </div>

      <ReviewSectionCard title="Account Details" onEdit={() => onEditStep(1)}>
        <p>
          <span className="font-medium text-foreground">{form.fullName}</span>
        </p>
        <p>{form.email}</p>
        <p>+91 {form.phone}</p>
      </ReviewSectionCard>

      <ReviewSectionCard title="Restaurant Info" onEdit={() => onEditStep(2)}>
        <p className="font-medium text-foreground">{form.restaurantName}</p>
        <p>{outletLabel[form.outletType] || form.outletType}</p>
        <p>{form.cuisineTypes.join(', ')}</p>
        {form.description ? <p className="line-clamp-2">{form.description}</p> : null}
        {form.avgCostForTwo ? <p>Avg cost for two: ₹{form.avgCostForTwo}</p> : null}
      </ReviewSectionCard>

      <ReviewSectionCard title="Location" onEdit={() => onEditStep(3)}>
        <p>
          {form.addressLine1}
          {form.addressLine2 ? `, ${form.addressLine2}` : ''}
        </p>
        <p>
          {form.locality}, {form.city}, {form.state} — {form.pincode}
        </p>
      </ReviewSectionCard>

      <ReviewSectionCard title="Services" onEdit={() => onEditStep(4)}>
        <p>{form.serviceTypes.join(', ')}</p>
        <p>{hoursSummary}</p>
      </ReviewSectionCard>

      <ReviewSectionCard title="Documents" onEdit={() => onEditStep(5)}>
        <p>FSSAI: {form.fssaiNumber} (exp. {form.fssaiExpiry})</p>
        <p>PAN: {form.panNumber}</p>
        {form.gstNumber ? <p>GST: {form.gstNumber}</p> : null}
        <p className="capitalize">{form.businessType.replace(/_/g, ' ')}</p>
      </ReviewSectionCard>

      <ReviewSectionCard title="Bank" onEdit={() => onEditStep(6)}>
        <p>{form.accountHolderName}</p>
        <p>{form.bankName || 'Bank'}</p>
        <p className="capitalize">{form.accountType} account</p>
        <p>••••{form.accountNumber.slice(-4)}</p>
      </ReviewSectionCard>

      <div className="space-y-3 rounded-xl border border-border p-4">
        <label className="flex items-start gap-3">
          <Checkbox
            checked={form.confirmAccurate}
            onCheckedChange={(c) => onChange({ confirmAccurate: c === true })}
          />
          <span className="text-sm leading-snug">
            I confirm that all the details provided are accurate and complete
          </span>
        </label>
        <label className="flex items-start gap-3">
          <Checkbox checked={form.agreeTerms} onCheckedChange={(c) => onChange({ agreeTerms: c === true })} />
          <span className="text-sm leading-snug">
            I agree to{' '}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline"
            >
              ReserveBites Partner Terms &amp; Conditions
            </a>
          </span>
        </label>
      </div>

      <Button
        type="button"
        className="h-12 w-full bg-primary text-base hover:bg-primary/90"
        disabled={!canSubmit || submitting}
        onClick={onSubmit}
      >
        {submitting ? 'Submitting…' : 'Submit Application'}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        🔒 Your information is safe with us · SSL encrypted
      </p>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  );
};

export default Step7Review;
