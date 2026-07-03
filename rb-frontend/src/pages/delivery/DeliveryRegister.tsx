import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import api from '@/lib/axios';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const STEPS = ['Personal', 'Documents', 'Vehicle', 'Work', 'Bank'] as const;

type FormState = {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  date_of_birth: string;
  profile_photo: File | null;
  aadhar_number: string;
  aadhar_document: File | null;
  pan_number: string;
  pan_document: File | null;
  driving_license_number: string;
  driving_license_document: File | null;
  vehicle_type: string;
  vehicle_number: string;
  rc_document: File | null;
  insurance_document: File | null;
  city: string;
  areas: string;
  availability: string;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  bank_name: string;
};

const emptyForm = (): FormState => ({
  full_name: '',
  email: '',
  phone: '',
  password: '',
  date_of_birth: '',
  profile_photo: null,
  aadhar_number: '',
  aadhar_document: null,
  pan_number: '',
  pan_document: null,
  driving_license_number: '',
  driving_license_document: null,
  vehicle_type: '',
  vehicle_number: '',
  rc_document: null,
  insurance_document: null,
  city: '',
  areas: '',
  availability: '',
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  bank_name: '',
});

const DeliveryRegister = () => {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const profilePhotoRef = useRef<File | null>(null);
  const aadharDocRef = useRef<File | null>(null);
  const panDocRef = useRef<File | null>(null);
  const licenseDocRef = useRef<File | null>(null);
  const rcDocRef = useRef<File | null>(null);
  const insuranceDocRef = useRef<File | null>(null);

  const setFileField = (
    key: 'profile_photo' | 'aadhar_document' | 'pan_document' | 'driving_license_document' | 'rc_document' | 'insurance_document',
    file: File | null,
    ref: React.MutableRefObject<File | null>,
  ) => {
    ref.current = file;
    setField(key, file);
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validateStep = (index: number) => {
    const next: Record<string, string> = {};

    if (index === 0) {
      if (!form.full_name.trim()) next.full_name = 'Full name is required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Valid email required';
      if (!/^\d{10}$/.test(form.phone)) next.phone = 'Phone must be 10 digits';
      if (form.password.length < 8) next.password = 'Password must be at least 8 characters';
    }

    if (index === 1) {
      if (!/^\d{12}$/.test(form.aadhar_number)) next.aadhar_number = 'Aadhar must be 12 digits';
      if (!form.aadhar_document) next.aadhar_document = 'Aadhar document required';
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(form.pan_number)) next.pan_number = 'Invalid PAN format';
      if (!form.pan_document) next.pan_document = 'PAN document required';
      if (!form.driving_license_number.trim()) next.driving_license_number = 'License number required';
      if (!form.driving_license_document) next.driving_license_document = 'License document required';
    }

    if (index === 2) {
      if (!form.vehicle_type) next.vehicle_type = 'Select vehicle type';
      if (!form.vehicle_number.trim()) next.vehicle_number = 'Vehicle number required';
    }

    if (index === 3) {
      if (!form.city.trim()) next.city = 'City is required';
      if (!form.availability) next.availability = 'Select availability';
    }

    if (index === 4) {
      if (!form.account_holder_name.trim()) next.account_holder_name = 'Account holder name required';
      if (!form.account_number.trim()) next.account_number = 'Account number required';
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(form.ifsc_code)) next.ifsc_code = 'Invalid IFSC code';
      if (!form.bank_name.trim()) next.bank_name = 'Bank name required';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) {
      toast.error('Fix the highlighted fields');
      return;
    }
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
  };

  const goBack = () => setStep((prev) => Math.max(0, prev - 1));

  const handleSubmit = async () => {
    if (!validateStep(4)) {
      toast.error('Fix the highlighted fields');
      return;
    }

    const areas = form.areas
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);

    const profilePhoto = profilePhotoRef.current ?? form.profile_photo;
    const aadharDoc = aadharDocRef.current ?? form.aadhar_document;
    const panDoc = panDocRef.current ?? form.pan_document;
    const licenseDoc = licenseDocRef.current ?? form.driving_license_document;
    const rcDoc = rcDocRef.current ?? form.rc_document;
    const insuranceDoc = insuranceDocRef.current ?? form.insurance_document;

    const formData = new FormData();
    formData.append('name', form.full_name.trim());
    formData.append('email', form.email.trim().toLowerCase());
    formData.append('phone', form.phone);
    formData.append('password', form.password);
    if (form.date_of_birth) formData.append('date_of_birth', form.date_of_birth);
    if (profilePhoto instanceof File) formData.append('profile_photo', profilePhoto);

    formData.append('aadhar_number', form.aadhar_number);
    if (aadharDoc instanceof File) formData.append('aadhar_document', aadharDoc);
    formData.append('pan_number', form.pan_number.toUpperCase());
    if (panDoc instanceof File) formData.append('pan_document', panDoc);
    formData.append('driving_license_number', form.driving_license_number.trim());
    if (licenseDoc instanceof File) formData.append('driving_license_document', licenseDoc);

    formData.append('vehicle_type', form.vehicle_type);
    formData.append('vehicle_number', form.vehicle_number.trim());
    if (rcDoc instanceof File) formData.append('rc_document', rcDoc);
    if (insuranceDoc instanceof File) formData.append('insurance_document', insuranceDoc);

    formData.append('city', form.city.trim());
    formData.append('preferred_areas', JSON.stringify(areas));
    formData.append('availability_type', form.availability);

    formData.append('account_holder_name', form.account_holder_name.trim());
    formData.append('account_number', form.account_number.trim());
    formData.append('ifsc_code', form.ifsc_code.toUpperCase());
    formData.append('bank_name', form.bank_name.trim());

    setSubmitting(true);
    try {
      await api.post('/api/delivery-agent/register/', formData);
      setSubmitted(true);
      toast.success('Application submitted successfully');
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data) {
        const data = err.response.data as Record<string, string[] | string>;
        const message = typeof data.detail === 'string'
          ? data.detail
          : Object.entries(data)
              .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
              .join(' | ');
        toast.error(message || 'Registration failed');
      } else {
        toast.error('Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-500" />
          <h1 className="mt-4 text-2xl font-bold text-slate-800">Application Submitted!</h1>
          <p className="mt-2 text-sm text-slate-500">
            You&apos;ll receive a notification once your application is approved.
          </p>
          <Link to="/delivery/login" className="mt-6 inline-block">
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">Go to Login</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-800">Delivery Partner Registration</h1>
          <p className="mt-1 text-sm text-slate-500">Join ReserveBites as a delivery partner</p>
        </div>

        <div className="flex items-center justify-center gap-2">
          {STEPS.map((label, index) => (
            <div key={label} className="flex items-center gap-2">
              <div
                className={cn(
                  'grid h-8 w-8 place-items-center rounded-full text-xs font-bold',
                  index <= step ? 'bg-orange-500 text-white' : 'bg-slate-200 text-slate-500',
                )}
              >
                {index + 1}
              </div>
              <span className={cn('hidden text-xs font-medium sm:inline', index <= step ? 'text-slate-800' : 'text-slate-400')}>
                {label}
              </span>
              {index < STEPS.length - 1 ? <div className="hidden h-px w-6 bg-slate-200 sm:block" /> : null}
            </div>
          ))}
        </div>

        <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          {step === 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full Name" error={errors.full_name}>
                <Input value={form.full_name} onChange={(e) => setField('full_name', e.target.value)} placeholder="Full name" />
              </Field>
              <Field label="Email" error={errors.email}>
                <Input type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} placeholder="Email" />
              </Field>
              <Field label="Phone" error={errors.phone}>
                <Input value={form.phone} onChange={(e) => setField('phone', e.target.value.replace(/[^\d]/g, '').slice(0, 10))} placeholder="10-digit phone" />
              </Field>
              <Field label="Password" error={errors.password}>
                <Input type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} placeholder="Min 8 characters" />
              </Field>
              <Field label="Date of Birth">
                <Input type="date" value={form.date_of_birth} onChange={(e) => setField('date_of_birth', e.target.value)} />
              </Field>
              <Field label="Profile Photo">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFileField('profile_photo', e.target.files?.[0] ?? null, profilePhotoRef)}
                />
              </Field>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Aadhar Number" error={errors.aadhar_number}>
                <Input value={form.aadhar_number} onChange={(e) => setField('aadhar_number', e.target.value.replace(/[^\d]/g, '').slice(0, 12))} placeholder="12 digits" />
              </Field>
              <Field label="Aadhar Document" error={errors.aadhar_document}>
                <Input type="file" onChange={(e) => setFileField('aadhar_document', e.target.files?.[0] ?? null, aadharDocRef)} />
              </Field>
              <Field label="PAN Number" error={errors.pan_number}>
                <Input value={form.pan_number} onChange={(e) => setField('pan_number', e.target.value.toUpperCase().slice(0, 10))} placeholder="ABCDE1234F" />
              </Field>
              <Field label="PAN Document" error={errors.pan_document}>
                <Input type="file" onChange={(e) => setFileField('pan_document', e.target.files?.[0] ?? null, panDocRef)} />
              </Field>
              <Field label="Driving License Number" error={errors.driving_license_number}>
                <Input value={form.driving_license_number} onChange={(e) => setField('driving_license_number', e.target.value)} />
              </Field>
              <Field label="Driving License Document" error={errors.driving_license_document}>
                <Input type="file" onChange={(e) => setFileField('driving_license_document', e.target.files?.[0] ?? null, licenseDocRef)} />
              </Field>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vehicle Type" error={errors.vehicle_type}>
                <Select value={form.vehicle_type} onValueChange={(value) => setField('vehicle_type', value)}>
                  <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bike">Bike</SelectItem>
                    <SelectItem value="scooter">Scooter</SelectItem>
                    <SelectItem value="bicycle">Bicycle</SelectItem>
                    <SelectItem value="car">Car</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Vehicle Number" error={errors.vehicle_number}>
                <Input value={form.vehicle_number} onChange={(e) => setField('vehicle_number', e.target.value)} placeholder="GJ01AB1234" />
              </Field>
              <Field label="RC Book (optional)">
                <Input type="file" onChange={(e) => setField('rc_document', e.target.files?.[0] ?? null)} />
              </Field>
              <Field label="Insurance (optional)">
                <Input type="file" onChange={(e) => setField('insurance_document', e.target.files?.[0] ?? null)} />
              </Field>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="City" error={errors.city}>
                <Input value={form.city} onChange={(e) => setField('city', e.target.value)} placeholder="Ahmedabad" />
              </Field>
              <Field label="Areas (comma-separated)">
                <Input value={form.areas} onChange={(e) => setField('areas', e.target.value)} placeholder="Satellite, Bopal, Vastrapur" />
              </Field>
              <Field label="Availability" error={errors.availability} className="sm:col-span-2">
                <Select value={form.availability} onValueChange={(value) => setField('availability', value)}>
                  <SelectTrigger><SelectValue placeholder="Select availability" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">Full Time</SelectItem>
                    <SelectItem value="part_time">Part Time</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Account Holder Name" error={errors.account_holder_name}>
                <Input value={form.account_holder_name} onChange={(e) => setField('account_holder_name', e.target.value)} />
              </Field>
              <Field label="Account Number" error={errors.account_number}>
                <Input value={form.account_number} onChange={(e) => setField('account_number', e.target.value.replace(/[^\d]/g, ''))} />
              </Field>
              <Field label="IFSC Code" error={errors.ifsc_code}>
                <Input value={form.ifsc_code} onChange={(e) => setField('ifsc_code', e.target.value.toUpperCase().slice(0, 11))} />
              </Field>
              <Field label="Bank Name" error={errors.bank_name}>
                <Input value={form.bank_name} onChange={(e) => setField('bank_name', e.target.value)} />
              </Field>
            </div>
          ) : null}

          <div className="mt-6 flex items-center justify-between">
            <Button variant="outline" className="rounded-xl" onClick={goBack} disabled={step === 0 || submitting}>
              <ChevronLeft className="mr-1 h-4 w-4" /> Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={goNext}>
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600" onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Submit Application
              </Button>
            )}
          </div>
        </div>

        <p className="text-center text-sm text-slate-500">
          Already registered?{' '}
          <Link to="/delivery/login" className="font-medium text-orange-500 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

const Field = ({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <div className={className}>
    <Label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</Label>
    {children}
    {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : null}
  </div>
);

export default DeliveryRegister;
