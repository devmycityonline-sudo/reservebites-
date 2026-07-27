import { useState } from 'react';
import axios from 'axios';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import FileUploadZone from '@/components/restaurant-register/FileUploadZone';
import ServiceCard from '@/components/restaurant-auth/ServiceCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { submitOwnerRegistration } from '@/services/ownerRegisterService';
import type { AccountStepData, RestaurantInfoStepData, ServicesStepData } from '@/types/restaurantAuth';
import { buildRegistrationPayload } from '@/types/restaurantAuth';

const services = [
  { value: 'dine_in', label: 'Dine In', description: 'Guests dine at your place' },
  { value: 'takeaway', label: 'Takeaway', description: 'Customers pick up their order' },
  { value: 'drive_through', label: 'Drive Thru', description: 'Order from their car' },
  { value: 'delivery', label: 'Delivery', description: 'We deliver to their doorstep' },
];

const schema = z
  .object({
    service_types: z.array(z.string()).min(1, 'Select at least one service'),
    seating_capacity: z.coerce.number().optional(),
    seating_type: z.enum(['indoor', 'outdoor', 'both', '']).optional(),
    delivery_radius_km: z.coerce.number().optional(),
    delivery_type: z.enum(['own', 'platform', '']).optional(),
    address_line1: z.string().min(1, 'Address is required'),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    pincode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
    fssai_number: z.string().min(1, 'FSSAI number is required'),
    fssai_document: z.custom<File | null>(),
    pan_number: z.string().min(1, 'PAN number is required'),
    pan_document: z.custom<File | null>(),
  })
  .superRefine((data, ctx) => {
    if (data.service_types.includes('dine_in')) {
      if (!data.seating_capacity) ctx.addIssue({ code: 'custom', message: 'Required', path: ['seating_capacity'] });
      if (!data.seating_type) ctx.addIssue({ code: 'custom', message: 'Required', path: ['seating_type'] });
    }
    if (data.service_types.includes('delivery')) {
      if (!data.delivery_radius_km) ctx.addIssue({ code: 'custom', message: 'Required', path: ['delivery_radius_km'] });
      if (!data.delivery_type) ctx.addIssue({ code: 'custom', message: 'Required', path: ['delivery_type'] });
    }
    if (!data.fssai_document) ctx.addIssue({ code: 'custom', message: 'Required', path: ['fssai_document'] });
    if (!data.pan_document) ctx.addIssue({ code: 'custom', message: 'Required', path: ['pan_document'] });
  });

type Step3ServicesProps = {
  account: AccountStepData;
  info: RestaurantInfoStepData;
  data: ServicesStepData;
  onChange: (data: ServicesStepData) => void;
  onBack: () => void;
  onSuccess: (email: string) => void;
};

const Step3Services = ({ account, info, data, onChange, onBack, onSuccess }: Step3ServicesProps) => {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const form = useForm<ServicesStepData>({
    resolver: zodResolver(schema),
    defaultValues: data,
    mode: 'onBlur',
  });

  const serviceTypes = form.watch('service_types') || [];

  const toggleService = (value: string) => {
    const next = serviceTypes.includes(value)
      ? serviceTypes.filter((v) => v !== value)
      : [...serviceTypes, value];
    form.setValue('service_types', next, { shouldValidate: true });
    onChange({ ...form.getValues(), service_types: next });
  };

  const submit = form.handleSubmit(async (values) => {
    onChange(values);
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = buildRegistrationPayload(account, info, values);
      await submitOwnerRegistration(payload.step1, payload.step2, payload.branches);
      onSuccess(account.email);
    } catch (err) {
      setSubmitError(axios.isAxiosError(err) ? err.response?.data?.detail || 'Submission failed.' : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-heading text-lg font-semibold">What services will you offer?</h3>
        <p className="mt-1 text-sm text-muted-foreground">Select all that apply — you can update these later.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {services.map((service) => (
          <ServiceCard
            key={service.value}
            value={service.value}
            label={service.label}
            description={service.description}
            selected={serviceTypes.includes(service.value)}
            onToggle={() => toggleService(service.value)}
          />
        ))}
      </div>
      {form.formState.errors.service_types ? (
        <p className="text-xs text-destructive">{form.formState.errors.service_types.message}</p>
      ) : null}

      <AnimatePresence>
        {serviceTypes.includes('dine_in') ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-border bg-muted/20 p-4"
          >
            <p className="mb-3 text-sm font-semibold">Dine-in details</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Seating capacity</Label>
                <Input type="number" className="mt-1" {...form.register('seating_capacity')} />
              </div>
              <div>
                <Label className="mb-2 block">Seating type</Label>
                <div className="flex flex-wrap gap-2">
                  {(['indoor', 'outdoor', 'both'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => form.setValue('seating_type', option)}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-xs font-medium capitalize',
                        form.watch('seating_type') === option
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-white',
                      )}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}

        {serviceTypes.includes('delivery') ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-border bg-muted/20 p-4"
          >
            <p className="mb-3 text-sm font-semibold">Delivery details</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Delivery radius (km)</Label>
                <Input type="number" min={0.01} max={50} step={0.01} className="mt-1" {...form.register('delivery_radius_km', { valueAsNumber: true })} />
              </div>
              <div>
                <Label className="mb-2 block">Delivery fleet</Label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => form.setValue('delivery_type', 'own')}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium',
                      form.watch('delivery_type') === 'own'
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-white',
                    )}
                  >
                    Own Fleet
                  </button>
                  <button
                    type="button"
                    onClick={() => form.setValue('delivery_type', 'platform')}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium',
                      form.watch('delivery_type') === 'platform'
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-white',
                    )}
                  >
                    Platform Handles
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4">
        <p className="mb-3 text-sm font-semibold text-foreground">Main branch & compliance</p>
        <div className="space-y-3">
          <div>
            <Label>Address line 1</Label>
            <Input className="mt-1" {...form.register('address_line1')} />
            {form.formState.errors.address_line1 ? (
              <p className="mt-1 text-xs text-destructive">{form.formState.errors.address_line1.message}</p>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label>City</Label>
              <Input className="mt-1" {...form.register('city')} />
            </div>
            <div>
              <Label>State</Label>
              <Input className="mt-1" {...form.register('state')} />
            </div>
            <div>
              <Label>Pincode</Label>
              <Input className="mt-1" maxLength={6} {...form.register('pincode')} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>FSSAI license number</Label>
              <Input className="mt-1" {...form.register('fssai_number')} />
              <div className="mt-2">
                <FileUploadZone
                  value={form.watch('fssai_document')}
                  onChange={(file) => form.setValue('fssai_document', file, { shouldValidate: true })}
                />
              </div>
            </div>
            <div>
              <Label>PAN number</Label>
              <Input className="mt-1" {...form.register('pan_number')} />
              <div className="mt-2">
                <FileUploadZone
                  value={form.watch('pan_document')}
                  onChange={(file) => form.setValue('pan_document', file, { shouldValidate: true })}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" className="flex-1 bg-primary hover:bg-primary/90" disabled={submitting} onClick={submit}>
          {submitting ? 'Submitting…' : 'Submit for Review'}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">Our team reviews applications within 24–48 hours</p>
    </div>
  );
};

export default Step3Services;
