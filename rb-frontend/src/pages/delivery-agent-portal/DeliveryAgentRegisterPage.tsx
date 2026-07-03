import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronLeft, Loader2, Mail, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { deliveryAgentPortalApi } from '@/services/deliveryAgentPortalApi';
import { appendUploadFile, isUploadableFile, type MultipartHttpError } from '@/lib/multipartUpload';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { cn } from '@/lib/utils';

const STEPS = ['Personal', 'Address', 'Documents', 'Vehicle', 'Bank'] as const;
const VERIFIED_EMAIL_KEY = 'da_register_verified_email';

const normalizedEmail = (email: string) => email.trim().toLowerCase();

const isStoredEmailVerified = (email: string) =>
  sessionStorage.getItem(VERIFIED_EMAIL_KEY) === normalizedEmail(email);

type FormState = {
  name: string;
  email: string;
  phone: string;
  alternate_phone: string;
  date_of_birth: string;
  gender: string;
  profile_photo: File | null;
  city: string;
  area: string;
  address_line: string;
  pincode: string;
  preferred_areas: string;
  availability_type: string;
  aadhar_number: string;
  aadhar_document: File | null;
  pan_number: string;
  pan_document: File | null;
  driving_license_number: string;
  driving_license_document: File | null;
  vehicle_type: string;
  vehicle_number: string;
  rc_document: File | null;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  bank_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

const emptyForm = (): FormState => ({
  name: '', email: '', phone: '', alternate_phone: '', date_of_birth: '', gender: '',
  profile_photo: null, city: '', area: '', address_line: '', pincode: '',
  preferred_areas: '', availability_type: '',
  aadhar_number: '', aadhar_document: null, pan_number: '', pan_document: null,
  driving_license_number: '', driving_license_document: null,
  vehicle_type: '', vehicle_number: '', rc_document: null,
  account_holder_name: '', account_number: '', ifsc_code: '', bank_name: '',
  emergency_contact_name: '',   emergency_contact_phone: '',
});

type UploadField = 'profile_photo' | 'aadhar_document' | 'pan_document' | 'driving_license_document' | 'rc_document';

type UploadedFiles = Record<UploadField, File | null>;

const emptyUploads = (): UploadedFiles => ({
  profile_photo: null,
  aadhar_document: null,
  pan_document: null,
  driving_license_document: null,
  rc_document: null,
});

type ExistingDocs = {
  profile_photo?: string | null;
  aadhar_document?: string | null;
  pan_document?: string | null;
  driving_license_document?: string | null;
  rc_document?: string | null;
};

type DeliveryAgentRegisterPageProps = {
  mode?: 'register' | 'resubmit';
};

const DeliveryAgentRegisterPage = ({ mode = 'register' }: DeliveryAgentRegisterPageProps) => {
  const isResubmit = mode === 'resubmit';
  const navigate = useNavigate();
  const { login } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [existingDocs, setExistingDocs] = useState<ExistingDocs>({});
  const [rejectionReason, setRejectionReason] = useState('');
  const [loadingProfile, setLoadingProfile] = useState(isResubmit);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [emailVerified, setEmailVerified] = useState(
    () => isResubmit || isStoredEmailVerified(form.email),
  );
  const [emailOtp, setEmailOtp] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const uploadedFilesRef = useRef<UploadedFiles>(emptyUploads());

  const setFileField = (key: UploadField, file: File | null) => {
    uploadedFilesRef.current[key] = file;
    set(key, file);
  };

  const getUpload = (key: UploadField) => uploadedFilesRef.current[key] ?? form[key];

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
    if (key === 'email') {
      setEmailVerified(false);
      setEmailOtpSent(false);
      setEmailOtp('');
      sessionStorage.removeItem(VERIFIED_EMAIL_KEY);
    }
  };

  useEffect(() => {
    if (!isResubmit) {
      setEmailVerified(isStoredEmailVerified(form.email));
    }
  }, [form.email, isResubmit]);

  useEffect(() => {
    if (!isResubmit) return;

    const loadProfile = async () => {
      try {
        const { data } = await deliveryAgentPortalApi.me();
        if (data.status !== 'rejected') {
          toast.error('You can only edit a rejected application.');
          navigate('/delivery-agent/dashboard', { replace: true });
          return;
        }

        setRejectionReason(data.rejection_reason || '');
        setExistingDocs({
          profile_photo: data.profile_photo_url,
          aadhar_document: data.aadhar_document_url,
          pan_document: data.pan_document_url,
          driving_license_document: data.driving_license_document_url,
          rc_document: data.rc_document_url,
        });
        setForm({
          name: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          alternate_phone: data.alternate_phone || '',
          date_of_birth: data.date_of_birth || '',
          gender: data.gender || '',
          profile_photo: null,
          city: data.city || '',
          area: data.area || '',
          address_line: data.address_line || '',
          pincode: data.pincode || '',
          preferred_areas: (data.preferred_areas || []).join(', '),
          availability_type: data.availability_type || '',
          aadhar_number: data.aadhar_number || '',
          aadhar_document: null,
          pan_number: data.pan_number || '',
          pan_document: null,
          driving_license_number: data.driving_license_number || '',
          driving_license_document: null,
          vehicle_type: data.vehicle_type || '',
          vehicle_number: data.vehicle_number || '',
          rc_document: null,
          account_holder_name: data.account_holder_name || '',
          account_number: data.account_number || '',
          ifsc_code: data.ifsc_code || '',
          bank_name: data.bank_name || '',
          emergency_contact_name: data.emergency_contact_name || '',
          emergency_contact_phone: data.emergency_contact_phone || '',
        });
        uploadedFilesRef.current = emptyUploads();
        setEmailVerified(true);
      } catch {
        toast.error('Could not load your application');
        navigate('/delivery-agent/dashboard', { replace: true });
      } finally {
        setLoadingProfile(false);
      }
    };

    void loadProfile();
  }, [isResubmit, navigate]);

  const sendEmailOtp = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setErrors((p) => ({ ...p, email: 'Valid email required' }));
      return;
    }
    setSendingEmailOtp(true);
    try {
      await deliveryAgentPortalApi.sendRegisterEmailOtp(form.email.trim().toLowerCase());
      setEmailOtpSent(true);
      toast.success('Verification code sent to your email');
    } catch (err) {
      const msg = axios.isAxiosError(err) && err.response?.data
        ? String((err.response.data as { email?: string[] }).email?.[0] || (err.response.data as { detail?: string }).detail || 'Failed to send OTP')
        : 'Failed to send OTP';
      toast.error(msg);
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const verifyEmailOtp = async () => {
    if (emailOtp.length !== 6) {
      toast.error('Enter 6-digit code');
      return;
    }
    setVerifyingEmail(true);
    try {
      await deliveryAgentPortalApi.verifyRegisterEmail(normalizedEmail(form.email), emailOtp);
      sessionStorage.setItem(VERIFIED_EMAIL_KEY, normalizedEmail(form.email));
      setEmailVerified(true);
      toast.success('Email verified');
    } catch (err) {
      const msg = axios.isAxiosError(err) && err.response?.data
        ? String((err.response.data as { otp?: string[] }).otp?.[0] || (err.response.data as { detail?: string }).detail || 'Invalid code')
        : 'Verification failed';
      toast.error(msg);
    } finally {
      setVerifyingEmail(false);
    }
  };

  const validateStep = (i: number) => {
    const e: Record<string, string> = {};
    if (i === 0) {
      if (!form.name.trim()) e.name = 'Required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Valid email required';
      if (!isResubmit && !emailVerified) e.email = 'Verify your email with OTP';
      if (!/^\d{10}$/.test(form.phone)) e.phone = '10 digits required';
      if (!form.date_of_birth) e.date_of_birth = 'Required';
      if (!form.gender) e.gender = 'Select gender';
    }
    if (i === 1) {
      if (!form.city.trim()) e.city = 'Required';
      if (!form.area.trim()) e.area = 'Required';
      if (!form.address_line.trim()) e.address_line = 'Required';
      if (!/^\d{6}$/.test(form.pincode)) e.pincode = '6-digit pincode';
      if (!form.availability_type) e.availability_type = 'Required';
    }
    if (i === 2) {
      if (!/^\d{12}$/.test(form.aadhar_number)) e.aadhar_number = '12 digits';
      if (!isUploadableFile(getUpload('aadhar_document')) && !existingDocs.aadhar_document) {
        e.aadhar_document = 'Upload Aadhar (JPG/PNG image)';
      }
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(form.pan_number)) e.pan_number = 'Invalid PAN';
      if (!isUploadableFile(getUpload('pan_document')) && !existingDocs.pan_document) {
        e.pan_document = 'Upload PAN (JPG/PNG image)';
      }
      if (!form.driving_license_number.trim()) e.driving_license_number = 'Required';
      if (!isUploadableFile(getUpload('driving_license_document')) && !existingDocs.driving_license_document) {
        e.driving_license_document = 'Upload license (JPG/PNG image)';
      }
    }
    if (i === 3) {
      if (!form.vehicle_type) e.vehicle_type = 'Required';
      if (!form.vehicle_number.trim()) e.vehicle_number = 'Required';
    }
    if (i === 4) {
      if (!form.account_holder_name.trim()) e.account_holder_name = 'Required';
      if (!form.account_number.trim()) e.account_number = 'Required';
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(form.ifsc_code)) e.ifsc_code = 'Invalid IFSC';
      if (!form.bank_name.trim()) e.bank_name = 'Required';
      if (!form.emergency_contact_name.trim()) e.emergency_contact_name = 'Required';
      if (!/^\d{10}$/.test(form.emergency_contact_phone)) e.emergency_contact_phone = '10 digits';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validateStep(step)) { toast.error('Please complete all fields'); return; }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const buildFormData = () => {
    const areas = form.preferred_areas.split(',').map((a) => a.trim()).filter(Boolean);

    const fd = new FormData();
    fd.append('name', form.name.trim());
    if (!isResubmit) fd.append('email', normalizedEmail(form.email));
    fd.append('phone', form.phone);
    if (form.alternate_phone) fd.append('alternate_phone', form.alternate_phone);
    fd.append('date_of_birth', form.date_of_birth);
    fd.append('gender', form.gender);
    appendUploadFile(fd, 'profile_photo', getUpload('profile_photo'));
    fd.append('city', form.city.trim());
    fd.append('area', form.area.trim());
    fd.append('address_line', form.address_line.trim());
    fd.append('pincode', form.pincode);
    fd.append('preferred_areas', JSON.stringify(areas.length ? areas : [form.area.trim()]));
    fd.append('availability_type', form.availability_type);
    fd.append('aadhar_number', form.aadhar_number);

    const requireAadhar = !isResubmit || !existingDocs.aadhar_document;
    const requirePan = !isResubmit || !existingDocs.pan_document;
    const requireLicense = !isResubmit || !existingDocs.driving_license_document;

    if (!appendUploadFile(fd, 'aadhar_document', getUpload('aadhar_document')) && requireAadhar) {
      throw new Error('Aadhar document missing — go back to Documents and upload again.');
    }
    fd.append('pan_number', form.pan_number.toUpperCase());
    if (!appendUploadFile(fd, 'pan_document', getUpload('pan_document')) && requirePan) {
      throw new Error('PAN document missing — go back to Documents and upload again.');
    }
    fd.append('driving_license_number', form.driving_license_number.trim());
    if (!appendUploadFile(fd, 'driving_license_document', getUpload('driving_license_document')) && requireLicense) {
      throw new Error('Driving license missing — go back to Documents and upload again.');
    }
    fd.append('vehicle_type', form.vehicle_type);
    fd.append('vehicle_number', form.vehicle_number.trim().toUpperCase());
    appendUploadFile(fd, 'rc_document', getUpload('rc_document'));
    fd.append('account_holder_name', form.account_holder_name.trim());
    fd.append('account_number', form.account_number.trim());
    fd.append('ifsc_code', form.ifsc_code.toUpperCase());
    fd.append('bank_name', form.bank_name.trim());
    fd.append('emergency_contact_name', form.emergency_contact_name.trim());
    fd.append('emergency_contact_phone', form.emergency_contact_phone);
    return fd;
  };

  const submit = async () => {
    for (let i = 0; i < STEPS.length; i += 1) {
      if (!validateStep(i)) {
        toast.error(isResubmit && i === 0 && emailVerified ? 'Please complete all fields' : 'Please complete all fields');
        setStep(i);
        return;
      }
    }

    if (!isResubmit && (!emailVerified || !isStoredEmailVerified(form.email))) {
      toast.error('Please verify your email with OTP before submitting');
      setStep(0);
      return;
    }

    let fd: FormData;
    try {
      fd = buildFormData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Please re-upload your documents';
      toast.error(msg);
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      if (isResubmit) {
        const { data } = await deliveryAgentPortalApi.resubmitApplication(fd);
        toast.success(data.detail || 'Application resubmitted for review.');
        navigate('/delivery-agent/dashboard', { replace: true });
        return;
      }

      const { data } = await deliveryAgentPortalApi.register(fd);
      login(data.access, data.refresh, data.user);
      sessionStorage.removeItem(VERIFIED_EMAIL_KEY);
      sessionStorage.setItem('da_just_registered', '1');
      toast.success('Application submitted! Admin is reviewing your profile.');
      navigate('/delivery-agent/dashboard', { replace: true });
    } catch (err) {
      const multipartErr = err as MultipartHttpError;
      if (multipartErr.response?.data) {
        const data = multipartErr.response.data as Record<string, string[] | string>;
        const msg = typeof data.message === 'string' ? data.message
          : typeof data.error === 'string' ? data.error
          : typeof data.detail === 'string' ? data.detail
          : Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' | ');
        toast.error(msg || (isResubmit ? 'Resubmit failed' : 'Registration failed'));
      } else if (axios.isAxiosError(err) && err.response?.data) {
        const data = err.response.data as Record<string, string[] | string>;
        const msg = typeof data.detail === 'string' ? data.detail
          : Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' | ');
        toast.error(msg || (isResubmit ? 'Resubmit failed' : 'Registration failed'));
      } else if (err instanceof Error && err.message) {
        toast.error(err.message);
      } else {
        toast.error(isResubmit ? 'Resubmit failed' : 'Registration failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-[#E23744]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="sticky top-0 z-10 border-b border-gray-100 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <Link to={isResubmit ? '/delivery-agent/dashboard' : '/delivery-agent'} className="text-gray-500 hover:text-gray-800"><ChevronLeft className="h-5 w-5" /></Link>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E23744]">
              {isResubmit ? 'Edit application' : `Step ${step + 1} of ${STEPS.length}`}
            </p>
            <p className="font-bold text-gray-900">{isResubmit ? 'Update & resubmit' : STEPS[step]}</p>
          </div>
        </div>
        <div className="mx-auto mt-2 flex max-w-lg gap-1">
          {STEPS.map((_, i) => (
            <div key={i} className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-[#E23744]' : 'bg-gray-200')} />
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4 py-6">
        {isResubmit && rejectionReason ? (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-red-500">Reason for rejection</p>
            <p className="mt-2 text-sm leading-relaxed text-gray-800">{rejectionReason}</p>
            <p className="mt-2 text-xs text-gray-600">Update the details below and resubmit for review.</p>
          </div>
        ) : null}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          {step === 0 && (
            <div className="space-y-4">
              <SectionTitle title="Personal details" subtitle="As per your government ID" />
              <Field label="Full name (as per Aadhar)" error={errors.name}>
                <Input value={form.name} onChange={(e) => set('name', e.target.value)} className={fc(errors.name)} placeholder="Full legal name" />
              </Field>
              <Field label="Email" error={errors.email}>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                  className={fc(errors.email)}
                  placeholder="you@example.com"
                  readOnly={isResubmit}
                  disabled={isResubmit}
                />
              </Field>

              {!isResubmit ? (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
                  <Mail className="h-4 w-4 text-[#E23744]" />
                  Verify email
                  {emailVerified ? (
                    <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-green-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                    </span>
                  ) : null}
                </div>
                {!emailVerified ? (
                  <div className="space-y-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full rounded-xl border-[#E23744] text-[#E23744]"
                      disabled={sendingEmailOtp || !form.email}
                      onClick={sendEmailOtp}
                    >
                      {sendingEmailOtp ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      {emailOtpSent ? 'Resend verification code' : 'Send verification code'}
                    </Button>
                    {emailOtpSent ? (
                      <>
                        <div className="flex justify-center">
                          <InputOTP maxLength={6} value={emailOtp} onChange={(v) => setEmailOtp(v.replace(/\D/g, ''))}>
                            <InputOTPGroup className="gap-1.5">
                              {Array.from({ length: 6 }).map((_, i) => (
                                <InputOTPSlot key={i} index={i} className="h-10 w-9 rounded-lg border-2" />
                              ))}
                            </InputOTPGroup>
                          </InputOTP>
                        </div>
                        <Button
                          type="button"
                          className="w-full rounded-xl bg-[#E23744] hover:bg-[#cb2f3b]"
                          disabled={verifyingEmail || emailOtp.length !== 6}
                          onClick={verifyEmailOtp}
                        >
                          {verifyingEmail ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          Verify email
                        </Button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
              ) : (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  Email verified — cannot be changed when resubmitting.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Field label="Mobile" error={errors.phone}>
                  <Input value={form.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} className={fc(errors.phone)} placeholder="10 digits" />
                </Field>
                <Field label="Alt. mobile (optional)">
                  <Input value={form.alternate_phone} onChange={(e) => set('alternate_phone', e.target.value.replace(/\D/g, '').slice(0, 10))} className="h-11 rounded-xl" placeholder="Optional" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date of birth" error={errors.date_of_birth}>
                  <Input type="date" value={form.date_of_birth} onChange={(e) => set('date_of_birth', e.target.value)} className={fc(errors.date_of_birth)} />
                </Field>
                <Field label="Gender" error={errors.gender}>
                  <Select value={form.gender} onValueChange={(v) => set('gender', v)}>
                    <SelectTrigger className={fc(errors.gender)}><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <FileField label="Profile photo (optional)" file={form.profile_photo} existingUrl={existingDocs.profile_photo} onChange={(f) => setFileField('profile_photo', f)} />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <SectionTitle title="Work location" subtitle="Where do you want to deliver?" />
              <Field label="City" error={errors.city}>
                <Input value={form.city} onChange={(e) => set('city', e.target.value)} className={fc(errors.city)} placeholder="Ahmedabad" />
              </Field>
              <Field label="Primary area / locality" error={errors.area}>
                <Input value={form.area} onChange={(e) => set('area', e.target.value)} className={fc(errors.area)} placeholder="Satellite, Bopal..." />
              </Field>
              <Field label="Full address" error={errors.address_line}>
                <Input value={form.address_line} onChange={(e) => set('address_line', e.target.value)} className={fc(errors.address_line)} placeholder="House no., street, landmark" />
              </Field>
              <Field label="Pincode" error={errors.pincode}>
                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} className={fc(errors.pincode)} placeholder="380015" />
              </Field>
              <Field label="Preferred zones (comma-separated)">
                <Input value={form.preferred_areas} onChange={(e) => set('preferred_areas', e.target.value)} className="h-11 rounded-xl" placeholder="Satellite, Vastrapur, Navrangpura" />
              </Field>
              <Field label="Availability" error={errors.availability_type}>
                <Select value={form.availability_type} onValueChange={(v) => set('availability_type', v)}>
                  <SelectTrigger className={fc(errors.availability_type)}><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">Full time (8+ hrs/day)</SelectItem>
                    <SelectItem value="part_time">Part time (flexible)</SelectItem>
                    <SelectItem value="weekend">Weekends only</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <SectionTitle title="Identity verification" subtitle="Required for partner onboarding" />
              <Field label="Aadhar number" error={errors.aadhar_number}>
                <Input value={form.aadhar_number} onChange={(e) => set('aadhar_number', e.target.value.replace(/\D/g, '').slice(0, 12))} className={fc(errors.aadhar_number)} placeholder="12 digits" />
              </Field>
              <FileField label="Aadhar card (front)" error={errors.aadhar_document} file={form.aadhar_document} existingUrl={existingDocs.aadhar_document} onChange={(f) => setFileField('aadhar_document', f)} required />
              <Field label="PAN number" error={errors.pan_number}>
                <Input value={form.pan_number} onChange={(e) => set('pan_number', e.target.value.toUpperCase().slice(0, 10))} className={fc(errors.pan_number)} placeholder="ABCDE1234F" />
              </Field>
              <FileField label="PAN card" error={errors.pan_document} file={form.pan_document} existingUrl={existingDocs.pan_document} onChange={(f) => setFileField('pan_document', f)} required />
              <Field label="Driving license number" error={errors.driving_license_number}>
                <Input value={form.driving_license_number} onChange={(e) => set('driving_license_number', e.target.value)} className={fc(errors.driving_license_number)} />
              </Field>
              <FileField label="Driving license" error={errors.driving_license_document} file={form.driving_license_document} existingUrl={existingDocs.driving_license_document} onChange={(f) => setFileField('driving_license_document', f)} required />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <SectionTitle title="Vehicle details" subtitle="Bike, scooter or car" />
              <Field label="Vehicle type" error={errors.vehicle_type}>
                <Select value={form.vehicle_type} onValueChange={(v) => set('vehicle_type', v)}>
                  <SelectTrigger className={fc(errors.vehicle_type)}><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bike">Bike</SelectItem>
                    <SelectItem value="Scooter">Scooter</SelectItem>
                    <SelectItem value="Car">Car</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Vehicle number plate" error={errors.vehicle_number}>
                <Input value={form.vehicle_number} onChange={(e) => set('vehicle_number', e.target.value.toUpperCase())} className={fc(errors.vehicle_number)} placeholder="GJ01AB1234" />
              </Field>
              <FileField label="RC book (optional)" file={form.rc_document} existingUrl={existingDocs.rc_document} onChange={(f) => setFileField('rc_document', f)} />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <SectionTitle title="Bank & emergency contact" subtitle="For weekly payouts" />
              <Field label="Account holder name" error={errors.account_holder_name}>
                <Input value={form.account_holder_name} onChange={(e) => set('account_holder_name', e.target.value)} className={fc(errors.account_holder_name)} />
              </Field>
              <Field label="Account number" error={errors.account_number}>
                <Input value={form.account_number} onChange={(e) => set('account_number', e.target.value.replace(/\D/g, ''))} className={fc(errors.account_number)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="IFSC code" error={errors.ifsc_code}>
                  <Input value={form.ifsc_code} onChange={(e) => set('ifsc_code', e.target.value.toUpperCase().slice(0, 11))} className={fc(errors.ifsc_code)} />
                </Field>
                <Field label="Bank name" error={errors.bank_name}>
                  <Input value={form.bank_name} onChange={(e) => set('bank_name', e.target.value)} className={fc(errors.bank_name)} />
                </Field>
              </div>
              <Field label="Emergency contact name" error={errors.emergency_contact_name}>
                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} className={fc(errors.emergency_contact_name)} />
              </Field>
              <Field label="Emergency contact phone" error={errors.emergency_contact_phone}>
                <Input value={form.emergency_contact_phone} onChange={(e) => set('emergency_contact_phone', e.target.value.replace(/\D/g, '').slice(0, 10))} className={fc(errors.emergency_contact_phone)} />
              </Field>
            </div>
          )}

          <div className="mt-6 flex gap-3">
            {step > 0 ? (
              <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="mr-1 h-4 w-4" /> Back
              </Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button type="button" className="flex-1 rounded-xl bg-[#E23744] hover:bg-[#cb2f3b]" onClick={next}>
                Continue <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" disabled={submitting} className="flex-1 rounded-xl bg-[#E23744] hover:bg-[#cb2f3b]" onClick={submit}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {isResubmit ? 'Resubmit Application' : 'Submit Application'}
              </Button>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-gray-500">
          {isResubmit ? (
            'Your updated application will be sent back to admin for review.'
          ) : (
            <>
              By submitting, you agree to ReserveBites partner terms. Already registered?{' '}
              <Link to="/delivery-agent/login" className="font-semibold text-[#E23744]">Login</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
};

const fc = (err?: string) => cn('h-11 rounded-xl', err && 'border-red-400');
const SectionTitle = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div className="mb-2">
    <h2 className="text-lg font-bold text-gray-900">{title}</h2>
    <p className="text-sm text-gray-500">{subtitle}</p>
  </div>
);
const Field = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
  <div>
    <Label className="mb-1.5 text-sm font-medium text-gray-700">{label}</Label>
    {children}
    {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : null}
  </div>
);
const FileField = ({
  label,
  file,
  existingUrl,
  onChange,
  error,
  required,
}: {
  label: string;
  file: File | null;
  existingUrl?: string | null;
  onChange: (f: File | null) => void;
  error?: string;
  required?: boolean;
}) => (
  <div>
    <Label className="mb-1.5 text-sm font-medium text-gray-700">{label}{required ? ' *' : ''}</Label>
    <label className={cn('flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-4 text-sm text-gray-600', error && 'border-red-400')}>
      <Upload className="h-5 w-5 shrink-0 text-[#E23744]" />
      <span className="truncate">
        {file ? file.name : existingUrl ? 'Document on file — tap to replace' : 'Tap to upload JPG or PNG'}
      </span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
    </label>
    {existingUrl && !file ? (
      <a href={existingUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-medium text-[#E23744] hover:underline">
        View current document
      </a>
    ) : null}
    {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : null}
  </div>
);

export default DeliveryAgentRegisterPage;
