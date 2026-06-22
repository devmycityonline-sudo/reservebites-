import { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2, Sparkles } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';

import CuisineChips from '@/components/restaurant-auth/CuisineChips';
import DocumentUploadRow from '@/components/restaurant-auth/DocumentUploadRow';
import OutletTypePills from '@/components/restaurant-auth/OutletTypePills';
import PriceRangePills from '@/components/restaurant-auth/PriceRangePills';
import ServiceCard from '@/components/restaurant-auth/ServiceCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { submitOwnerRegistration } from '@/services/ownerRegisterService';
import {
  emptyRegisterForm,
  type RegisterFiles,
  type RegisterFormState,
} from '@/types/restaurantRegisterForm';

const SERVICES = [
  { value: 'dine_in', label: 'Dine In', description: 'Guests eat at your place' },
  { value: 'takeaway', label: 'Takeaway', description: 'Customers pick up orders' },
  { value: 'drive_through', label: 'Drive Through', description: 'Order from their car' },
  { value: 'delivery', label: 'Delivery', description: 'Deliver to their doorstep' },
];

const BUSINESS_TYPES = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'private_limited', label: 'Pvt Ltd' },
  { value: 'llp', label: 'LLP' },
] as const;

const Section = ({ num, title, children }: { num: number; title: string; children: React.ReactNode }) => (
  <section className="mb-12">
    <h2 className="text-lg font-bold text-foreground">
      {num}. {title}
    </h2>
    <hr className="mb-6 mt-2 border-gray-200" />
    <div className="space-y-5">{children}</div>
  </section>
);

const RestaurantRegisterDetails = () => {
  const { user, isAuthenticated } = useAuth();
  const [form, setForm] = useState<RegisterFormState>(() => ({
    ...emptyRegisterForm(),
    email: user?.email || '',
  }));
  const [files, setFiles] = useState<RegisterFiles>({
    fssaiDocument: null,
    panDocument: null,
    gstDocument: null,
    cancelledCheque: null,
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [accountError, setAccountError] = useState('');

  const patch = (p: Partial<RegisterFormState>) => setForm((prev) => ({ ...prev, ...p }));

  useEffect(() => {
    if (user?.email) patch({ email: user.email });
  }, [user?.email]);

  useEffect(() => {
    if (form.pincode.length !== 6) return;
    let cancelled = false;
    (async () => {
      setPinLoading(true);
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${form.pincode}`);
        const data = await res.json();
        const post = data?.[0]?.PostOffice?.[0];
        if (!cancelled && post) {
          patch({ city: post.District || form.city, state: post.State || form.state });
        }
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setPinLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.pincode]);

  useEffect(() => {
    if (form.ifscCode.length !== 11) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`https://ifsc.razorpay.com/${form.ifscCode.toUpperCase()}`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!cancelled) patch({ bankName: `${data.BANK}, ${data.BRANCH}` });
      } catch {
        if (!cancelled) patch({ bankName: '' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.ifscCode]);

  if (!isAuthenticated) {
    return <Navigate to="/restaurant/register" replace />;
  }

  const toggleService = (v: string) => {
    patch({
      serviceTypes: form.serviceTypes.includes(v)
        ? form.serviceTypes.filter((s) => s !== v)
        : [...form.serviceTypes, v],
    });
  };

  const canSubmit =
    form.fullName.trim() &&
    form.phone.length === 10 &&
    form.restaurantName.trim() &&
    form.outletType &&
    form.cuisineTypes.length > 0 &&
    form.priceRange &&
    form.pincode.length === 6 &&
    form.locality.trim() &&
    form.addressLine1.trim() &&
    form.serviceTypes.length > 0 &&
    form.fssaiNumber.length === 14 &&
    form.fssaiExpiry &&
    files.fssaiDocument &&
    files.panDocument &&
    files.cancelledCheque &&
    form.panNumber.length === 10 &&
    form.ownerNameOnPan.trim() &&
    form.businessType &&
    form.accountHolderName.trim() &&
    form.accountNumber.length >= 9 &&
    form.ifscCode.length === 11 &&
    form.accountType &&
    form.confirmAccurate &&
    form.agreeTerms;

  const handleSubmit = async () => {
    if (form.accountNumber !== form.confirmAccountNumber) {
      setAccountError('Account numbers must match');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitOwnerRegistration(form, files);
      setSubmitted(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setSubmitError(
        axios.isAxiosError(err) && typeof err.response?.data?.detail === 'string'
          ? err.response.data.detail
          : 'Submission failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-5 py-12 text-center">
        <div className="success-checkmark mb-6">
          <div className="success-checkmark-circle !border-green-500" />
          <div className="success-checkmark-stem !bg-green-500" />
          <div className="success-checkmark-kick !bg-green-500" />
        </div>
        <h1 className="text-2xl font-bold">Application submitted successfully!</h1>
        <p className="mt-3 max-w-md text-muted-foreground">
          We&apos;ll review and notify you at <strong>{form.email}</strong> within 24–48 hours
        </p>
        <Button asChild className="mt-8 bg-primary hover:bg-primary/90">
          <Link to="/restaurant">Back to Home</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pb-28">
      <header className="sticky top-0 z-40 border-b border-gray-100 bg-white px-6 py-4">
        <Link to="/restaurant" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Sparkles className="h-3.5 w-3.5 text-white" />
          </span>
          <span className="font-heading text-sm font-bold">ReserveBites Partner</span>
        </Link>
        <p className="mt-2 text-xs text-muted-foreground">Signed in as {form.email}</p>
      </header>

      <div className="mx-auto max-w-2xl px-5 py-10">
        <h1 className="text-2xl font-bold">Restaurant registration</h1>
        <p className="mt-1 text-sm text-muted-foreground">Complete all sections below to submit your application</p>

        <div className="mt-10">
          <Section num={1} title="Owner Details">
            <div>
              <Label>Full Name</Label>
              <Input className="mt-1.5" value={form.fullName} onChange={(e) => patch({ fullName: e.target.value })} />
            </div>
            <div>
              <Label>Phone Number</Label>
              <div className="mt-1.5 flex">
                <span className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm">+91</span>
                <Input
                  className="rounded-l-none"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.phone}
                  onChange={(e) => patch({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                />
              </div>
            </div>
          </Section>

          <Section num={2} title="Restaurant Info">
            <div>
              <Label>Restaurant Name</Label>
              <Input className="mt-1.5" value={form.restaurantName} onChange={(e) => patch({ restaurantName: e.target.value })} />
            </div>
            <div>
              <Label className="mb-2 block">Outlet Type</Label>
              <OutletTypePills value={form.outletType} onChange={(outletType) => patch({ outletType })} />
            </div>
            <div>
              <Label className="mb-2 block">Cuisine Types</Label>
              <CuisineChips value={form.cuisineTypes} onChange={(cuisineTypes) => patch({ cuisineTypes })} />
            </div>
            <div>
              <Label>Description</Label>
              <div className="relative mt-1.5">
                <Textarea
                  rows={4}
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  placeholder="What makes your restaurant special?"
                />
                <span className="absolute bottom-2 right-2 text-xs text-muted-foreground">{form.description.length}/500</span>
              </div>
            </div>
            <div>
              <Label>Average cost for two (₹)</Label>
              <Input
                className="mt-1.5"
                inputMode="numeric"
                value={form.avgCostForTwo ?? ''}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '');
                  patch({ avgCostForTwo: v ? Number(v) : undefined });
                }}
              />
            </div>
            <div>
              <Label className="mb-2 block">Price Range</Label>
              <PriceRangePills value={form.priceRange} onChange={(priceRange) => patch({ priceRange })} />
            </div>
          </Section>

          <Section num={3} title="Location">
            <div>
              <Label>Pincode</Label>
              <Input
                className="mt-1.5"
                inputMode="numeric"
                maxLength={6}
                value={form.pincode}
                onChange={(e) => patch({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              />
              {pinLoading ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Looking up…
                </p>
              ) : null}
              {form.pincode.length === 6 && form.city ? (
                <p className="mt-2 text-sm text-primary">📍 {form.city}, {form.state}</p>
              ) : null}
            </div>
            <div>
              <Label>Locality / Area</Label>
              <Input className="mt-1.5" value={form.locality} onChange={(e) => patch({ locality: e.target.value })} />
            </div>
            <div>
              <Label>Street Address</Label>
              <Input className="mt-1.5" value={form.addressLine1} onChange={(e) => patch({ addressLine1: e.target.value })} />
            </div>
          </Section>

          <Section num={4} title="Services">
            <p className="text-sm text-muted-foreground">What will you offer?</p>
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
              <div className="space-y-4 rounded-lg border border-orange-100 bg-orange-50/40 p-4">
                <p className="text-sm font-semibold">Dine In</p>
                <Input
                  type="number"
                  placeholder="Seating capacity"
                  value={form.seatingCapacity ?? ''}
                  onChange={(e) => patch({ seatingCapacity: e.target.value ? Number(e.target.value) : undefined })}
                />
                <div className="flex gap-2">
                  {(['indoor', 'outdoor', 'both'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => patch({ seatingType: t })}
                      className={cn(
                        'flex-1 rounded-lg border py-2 text-sm capitalize',
                        form.seatingType === t ? 'border-primary bg-primary text-white' : 'border-gray-300 bg-white',
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {form.serviceTypes.includes('delivery') ? (
              <div className="space-y-4 rounded-lg border border-orange-100 bg-orange-50/40 p-4">
                <p className="text-sm font-semibold">Delivery</p>
                <Input
                  type="number"
                  placeholder="Delivery radius (km)"
                  value={form.deliveryRadiusKm ?? ''}
                  onChange={(e) => patch({ deliveryRadiusKm: e.target.value ? Number(e.target.value) : undefined })}
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  {[
                    { value: 'own' as const, label: 'Own Fleet' },
                    { value: 'platform' as const, label: 'Platform Handles' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patch({ deliveryType: opt.value })}
                      className={cn(
                        'flex-1 rounded-lg border py-2 text-sm',
                        form.deliveryType === opt.value ? 'border-primary bg-primary text-white' : 'border-gray-300 bg-white',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </Section>

          <Section num={5} title="Documents & Legal">
            <Input
              placeholder="FSSAI License Number (14 digits)"
              inputMode="numeric"
              maxLength={14}
              value={form.fssaiNumber}
              onChange={(e) => patch({ fssaiNumber: e.target.value.replace(/\D/g, '').slice(0, 14) })}
            />
            <div>
              <Label>FSSAI Expiry Date</Label>
              <Input className="mt-1.5" type="date" value={form.fssaiExpiry} onChange={(e) => patch({ fssaiExpiry: e.target.value })} />
            </div>
            <DocumentUploadRow label="FSSAI License Document" file={files.fssaiDocument} onChange={(f) => setFiles((p) => ({ ...p, fssaiDocument: f }))} />
            <DocumentUploadRow label="PAN Card" file={files.panDocument} onChange={(f) => setFiles((p) => ({ ...p, panDocument: f }))} />
            <DocumentUploadRow label="Cancelled Cheque" file={files.cancelledCheque} onChange={(f) => setFiles((p) => ({ ...p, cancelledCheque: f }))} />
            <Input
              placeholder="PAN Number"
              className="uppercase"
              maxLength={10}
              value={form.panNumber}
              onChange={(e) => patch({ panNumber: e.target.value.toUpperCase().slice(0, 10) })}
            />
            <Input
              placeholder="Owner name as on PAN"
              value={form.ownerNameOnPan}
              onChange={(e) => patch({ ownerNameOnPan: e.target.value })}
            />
            <div>
              <Label>GST Number (Optional)</Label>
              <Input className="mt-1.5" value={form.gstNumber} onChange={(e) => patch({ gstNumber: e.target.value })} />
            </div>
            <div>
              <Label className="mb-2 block">Business Type</Label>
              <div className="flex flex-wrap gap-2">
                {BUSINESS_TYPES.map((bt) => (
                  <button
                    key={bt.value}
                    type="button"
                    onClick={() => patch({ businessType: bt.value })}
                    className={cn(
                      'rounded-full border px-3 py-2 text-sm',
                      form.businessType === bt.value ? 'border-primary bg-primary text-white' : 'border-gray-300',
                    )}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section num={6} title="Bank Details">
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">🔒 Used only for weekly payouts. SSL encrypted.</p>
            <Input placeholder="Account Holder Name" value={form.accountHolderName} onChange={(e) => patch({ accountHolderName: e.target.value })} />
            <Input
              inputMode="numeric"
              placeholder="Bank Account Number"
              value={form.accountNumber}
              onChange={(e) => patch({ accountNumber: e.target.value.replace(/\D/g, '') })}
            />
            <Input
              inputMode="numeric"
              placeholder="Confirm Account Number"
              value={form.confirmAccountNumber}
              onBlur={() =>
                setAccountError(
                  form.confirmAccountNumber && form.accountNumber !== form.confirmAccountNumber
                    ? 'Account numbers must match'
                    : '',
                )
              }
              onChange={(e) => patch({ confirmAccountNumber: e.target.value.replace(/\D/g, '') })}
            />
            {accountError ? <p className="text-xs text-red-500">{accountError}</p> : null}
            <Input
              placeholder="IFSC Code"
              className="uppercase"
              maxLength={11}
              value={form.ifscCode}
              onChange={(e) => patch({ ifscCode: e.target.value.toUpperCase().slice(0, 11) })}
            />
            {form.bankName ? <p className="text-sm text-green-600">✓ {form.bankName}</p> : null}
            <div className="flex gap-2">
              {(['current', 'savings'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => patch({ accountType: t })}
                  className={cn(
                    'flex-1 rounded-lg border py-2.5 text-sm capitalize',
                    form.accountType === t ? 'border-primary bg-primary text-white' : 'border-gray-300',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </Section>

          <Section num={7} title="Terms">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={form.confirmAccurate}
                onChange={(e) => patch({ confirmAccurate: e.target.checked })}
                className="mt-1"
              />
              <span className="text-sm">I confirm all details are accurate</span>
            </label>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={form.agreeTerms}
                onChange={(e) => patch({ agreeTerms: e.target.checked })}
                className="mt-1"
              />
              <span className="text-sm">
                I agree to{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  ReserveBites Partner Terms &amp; Conditions
                </a>
              </span>
            </label>
            {submitError ? <p className="text-sm text-red-500">{submitError}</p> : null}
            <p className="text-center text-xs text-muted-foreground">🔒 Your data is safe · 256-bit SSL</p>
          </Section>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 border-t border-gray-200 bg-white p-4 shadow-lg">
        <div className="mx-auto max-w-2xl px-5">
          <Button
            type="button"
            className="h-12 w-full bg-primary text-base hover:bg-primary/90"
            disabled={!canSubmit || submitting}
            onClick={handleSubmit}
          >
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Submit Application'}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default RestaurantRegisterDetails;
