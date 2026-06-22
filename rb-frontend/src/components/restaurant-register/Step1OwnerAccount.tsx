import { useState } from 'react';
import axios from 'axios';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { sendOwnerOtp, verifyOwnerOtp } from '@/services/ownerRegisterService';
import type { Step1Data } from '@/types/restaurantRegister';
import OtpInput from './OtpInput';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  full_name: z.string().min(2, 'Full name is required'),
  phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits'),
});

type FormValues = z.infer<typeof schema>;

type Step1OwnerAccountProps = {
  defaultValues: Step1Data;
  otpVerified: boolean;
  onVerified: (data: Step1Data) => void;
  onNext: (data: Step1Data) => void;
};

const Step1OwnerAccount = ({ defaultValues, otpVerified, onVerified, onNext }: Step1OwnerAccountProps) => {
  const { login } = useAuth();
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: defaultValues.email,
      full_name: defaultValues.full_name,
      phone: defaultValues.phone,
    },
  });

  const handleSendOtp = async () => {
    const valid = await form.trigger('email');
    if (!valid) return;
    setError('');
    setSending(true);
    try {
      await sendOwnerOtp(form.getValues('email'));
      setOtpSent(true);
    } catch (err) {
      setError(axios.isAxiosError(err) ? 'Failed to send OTP.' : 'Something went wrong.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    setVerifying(true);
    try {
      const email = form.getValues('email');
      const { data } = await verifyOwnerOtp(email, otp);
      login(data.access, data.refresh, data.user);

      if (!data.is_new_user) {
        if (data.approval_status === 'pending') {
          onVerified({ ...form.getValues(), otpVerified: true });
          window.location.href = '/restaurant/register/success';
          return;
        }
        if (data.approval_status === 'approved') {
          window.location.href = data.user.redirect_to || '/restaurant-panel';
          return;
        }
        if (data.approval_status === 'rejected') {
          setError(data.rejection_reason || 'Your application was rejected.');
          return;
        }
      }

      onVerified({ ...form.getValues(), otpVerified: true });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.otp?.[0] || err.response?.data?.email?.[0] || 'Invalid OTP.');
      } else {
        setError('Verification failed.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleNext = form.handleSubmit((values) => {
    if (!otpVerified) {
      setError('Please verify your email with OTP first.');
      return;
    }
    onNext({ ...values, otpVerified: true });
  });

  return (
    <div className="space-y-5">
      <div>
        <Label htmlFor="email">Email</Label>
        <div className="mt-1 flex gap-2">
          <Input id="email" type="email" {...form.register('email')} />
          <Button type="button" variant="outline" disabled={sending} onClick={handleSendOtp}>
            {sending ? 'Sending...' : 'Send OTP'}
          </Button>
        </div>
        {form.formState.errors.email ? (
          <p className="mt-1 text-sm text-red-500">{form.formState.errors.email.message}</p>
        ) : null}
      </div>

      {otpSent ? (
        <div className="space-y-3">
          <Label>Enter 6-digit OTP</Label>
          <OtpInput value={otp} onChange={setOtp} disabled={verifying || otpVerified} />
          {!otpVerified ? (
            <Button type="button" className="bg-[#FF4500] text-white hover:bg-[#e63e00]" disabled={verifying || otp.length !== 6} onClick={handleVerifyOtp}>
              {verifying ? 'Verifying...' : 'Verify OTP'}
            </Button>
          ) : (
            <p className="text-sm font-medium text-green-600">Email verified</p>
          )}
        </div>
      ) : null}

      <div>
        <Label htmlFor="full_name">Full name</Label>
        <Input id="full_name" className="mt-1" {...form.register('full_name')} />
        {form.formState.errors.full_name ? (
          <p className="mt-1 text-sm text-red-500">{form.formState.errors.full_name.message}</p>
        ) : null}
      </div>

      <div>
        <Label htmlFor="phone">Phone number</Label>
        <Input id="phone" className="mt-1" maxLength={10} {...form.register('phone')} />
        {form.formState.errors.phone ? (
          <p className="mt-1 text-sm text-red-500">{form.formState.errors.phone.message}</p>
        ) : null}
      </div>

      {error ? <p className="text-sm text-red-500">{error}</p> : null}

      <Button type="button" className="w-full bg-[#FF4500] text-white hover:bg-[#e63e00]" onClick={handleNext}>
        Next
      </Button>
    </div>
  );
};

export default Step1OwnerAccount;
