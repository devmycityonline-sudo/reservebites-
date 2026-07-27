import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Step2Data } from '@/types/restaurantRegister';
import { defaultOperatingHours } from '@/types/restaurantRegister';
import CuisineChips from './CuisineChips';
import FileUploadZone from './FileUploadZone';
import OperatingHoursGrid from './OperatingHoursGrid';
import ServiceTypeChips from './ServiceTypeChips';

const hoursSchema = z.record(
  z.object({
    is_open: z.boolean(),
    open: z.string(),
    close: z.string(),
  }),
);

const schema = z
  .object({
    name: z.string().min(2, 'Restaurant name is required'),
    cuisine_types: z.array(z.string()).min(1, 'Select at least one cuisine'),
    description: z.string().max(500, 'Maximum 500 characters'),
    avg_cost_for_two: z.coerce.number().optional(),
    price_range: z.enum(['budget', 'mid', 'premium', '']).optional(),
    service_types: z.array(z.string()).min(1, 'Select at least one service type'),
    seating_capacity: z.coerce.number().optional(),
    seating_type: z.enum(['indoor', 'outdoor', 'both', '']).optional(),
    delivery_radius_km: z.coerce.number().optional(),
    delivery_type: z.enum(['own', 'platform', '']).optional(),
    operating_hours: hoursSchema,
    fssai_number: z.string().min(1, 'FSSAI number is required'),
    fssai_document: z.custom<File | null>(),
    gst_number: z.string().optional(),
    pan_number: z.string().min(1, 'PAN number is required'),
    pan_document: z.custom<File | null>(),
    bank_account_number: z.string().optional(),
    ifsc_code: z.string().optional(),
    account_holder_name: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const openDays = Object.values(data.operating_hours).filter((day) => day.is_open);
    if (!openDays.length) {
      ctx.addIssue({ code: 'custom', message: 'At least one day must be open', path: ['operating_hours'] });
    }
    if (data.service_types.includes('dine_in')) {
      if (!data.seating_capacity) ctx.addIssue({ code: 'custom', message: 'Required for dine-in', path: ['seating_capacity'] });
      if (!data.seating_type) ctx.addIssue({ code: 'custom', message: 'Required for dine-in', path: ['seating_type'] });
    }
    if (data.service_types.includes('delivery')) {
      if (!data.delivery_radius_km) ctx.addIssue({ code: 'custom', message: 'Required for delivery', path: ['delivery_radius_km'] });
      if (!data.delivery_type) ctx.addIssue({ code: 'custom', message: 'Required for delivery', path: ['delivery_type'] });
    }
    if (!data.fssai_document) ctx.addIssue({ code: 'custom', message: 'FSSAI document is required', path: ['fssai_document'] });
    if (!data.pan_document) ctx.addIssue({ code: 'custom', message: 'PAN document is required', path: ['pan_document'] });
  });

type Step2RestaurantDetailsProps = {
  defaultValues: Step2Data;
  onBack: () => void;
  onNext: (data: Step2Data) => void;
};

const Step2RestaurantDetails = ({ defaultValues, onBack, onNext }: Step2RestaurantDetailsProps) => {
  const form = useForm<Step2Data>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues.operating_hours ? defaultValues : { ...defaultValues, operating_hours: defaultOperatingHours() },
  });

  const serviceTypes = form.watch('service_types') || [];
  const description = form.watch('description') || '';

  const submit = form.handleSubmit(onNext);

  return (
    <div className="space-y-6">
      <div>
        <Label>Restaurant name</Label>
        <Input className="mt-1" {...form.register('name')} />
        {form.formState.errors.name ? <p className="mt-1 text-sm text-red-500">{form.formState.errors.name.message}</p> : null}
      </div>

      <div>
        <Label className="mb-2 block">Cuisine types</Label>
        <CuisineChips value={form.watch('cuisine_types') || []} onChange={(value) => form.setValue('cuisine_types', value, { shouldValidate: true })} />
        {form.formState.errors.cuisine_types ? <p className="mt-1 text-sm text-red-500">{form.formState.errors.cuisine_types.message}</p> : null}
      </div>

      <div>
        <Label>Description</Label>
        <Textarea className="mt-1" rows={4} maxLength={500} {...form.register('description')} />
        <p className="mt-1 text-xs text-gray-500">{description.length}/500</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label>Average cost for two (₹)</Label>
          <Input type="number" className="mt-1" {...form.register('avg_cost_for_two')} />
        </div>
        <div>
          <Label className="mb-2 block">Price range</Label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'budget', label: 'Budget' },
              { value: 'mid', label: 'Mid-range' },
              { value: 'premium', label: 'Premium' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => form.setValue('price_range', option.value as Step2Data['price_range'])}
                className={`rounded-full border px-3 py-1.5 text-sm ${form.watch('price_range') === option.value ? 'border-[#FF4500] bg-orange-50 text-[#FF4500]' : 'border-gray-200'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <Label className="mb-2 block">Service types</Label>
        <ServiceTypeChips value={serviceTypes} onChange={(value) => form.setValue('service_types', value, { shouldValidate: true })} />
        {form.formState.errors.service_types ? <p className="mt-1 text-sm text-red-500">{form.formState.errors.service_types.message}</p> : null}
      </div>

      {serviceTypes.includes('dine_in') ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Seating capacity</Label>
            <Input type="number" className="mt-1" {...form.register('seating_capacity')} />
          </div>
          <div>
            <Label className="mb-2 block">Seating type</Label>
            <div className="flex gap-2">
              {(['indoor', 'outdoor', 'both'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => form.setValue('seating_type', option)}
                  className={`rounded-full border px-3 py-1.5 text-sm capitalize ${form.watch('seating_type') === option ? 'border-[#FF4500] bg-orange-50 text-[#FF4500]' : 'border-gray-200'}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {serviceTypes.includes('delivery') ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Delivery radius (km)</Label>
            <Input type="number" min={0.01} max={50} step={0.01} className="mt-1" {...form.register('delivery_radius_km', { valueAsNumber: true })} />
          </div>
          <div>
            <Label className="mb-2 block">Delivery type</Label>
            <div className="flex gap-2">
              <button type="button" onClick={() => form.setValue('delivery_type', 'own')} className={`rounded-full border px-3 py-1.5 text-sm ${form.watch('delivery_type') === 'own' ? 'border-[#FF4500] bg-orange-50 text-[#FF4500]' : 'border-gray-200'}`}>
                Own fleet
              </button>
              <button type="button" onClick={() => form.setValue('delivery_type', 'platform')} className={`rounded-full border px-3 py-1.5 text-sm ${form.watch('delivery_type') === 'platform' ? 'border-[#FF4500] bg-orange-50 text-[#FF4500]' : 'border-gray-200'}`}>
                Platform delivery
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div>
        <Label className="mb-2 block">Operating hours</Label>
        <OperatingHoursGrid value={form.watch('operating_hours')} onChange={(value) => form.setValue('operating_hours', value, { shouldValidate: true })} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label>FSSAI license number</Label>
          <Input className="mt-1" {...form.register('fssai_number')} />
          <div className="mt-2">
            <FileUploadZone value={form.watch('fssai_document')} onChange={(file) => form.setValue('fssai_document', file, { shouldValidate: true })} />
          </div>
        </div>
        <div>
          <Label>PAN number</Label>
          <Input className="mt-1" {...form.register('pan_number')} />
          <div className="mt-2">
            <FileUploadZone value={form.watch('pan_document')} onChange={(file) => form.setValue('pan_document', file, { shouldValidate: true })} />
          </div>
        </div>
      </div>

      <div>
        <Label>GST number (optional)</Label>
        <Input className="mt-1" {...form.register('gst_number')} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <Label>Bank account number</Label>
          <Input className="mt-1" {...form.register('bank_account_number')} />
        </div>
        <div>
          <Label>IFSC code</Label>
          <Input className="mt-1" {...form.register('ifsc_code')} />
        </div>
        <div>
          <Label>Account holder name</Label>
          <Input className="mt-1" {...form.register('account_holder_name')} />
        </div>
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" className="flex-1 bg-[#FF4500] text-white hover:bg-[#e63e00]" onClick={submit}>
          Next
        </Button>
      </div>
    </div>
  );
};

export default Step2RestaurantDetails;
