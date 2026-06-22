import { useCallback, useEffect, useRef, useState } from 'react';

import axios from 'axios';

import { CheckCircle2, Loader2 } from 'lucide-react';



import OtpInput from '@/components/restaurant-auth/OtpInput';

import { Button } from '@/components/ui/button';

import { Input } from '@/components/ui/input';

import { Label } from '@/components/ui/label';

import { useAuth } from '@/context/AuthContext';

import { cn } from '@/lib/utils';

import { sendOwnerOtp, verifyOwnerOtp } from '@/services/ownerRegisterService';

import { step1Schema } from '@/types/restaurantRegisterForm';

import type { RegisterFormState } from '@/types/restaurantRegisterForm';



type Step1AccountProps = {

  form: RegisterFormState;

  onChange: (patch: Partial<RegisterFormState>) => void;

  onNext: () => void;

};



const parseVerifyError = (err: unknown) => {

  if (!axios.isAxiosError(err)) return 'Invalid OTP, try again';

  const data = err.response?.data as Record<string, unknown> | undefined;

  if (!data) return 'Invalid OTP, try again';

  const otp = data.otp;

  if (Array.isArray(otp) && otp[0]) return String(otp[0]);

  const email = data.email;

  if (Array.isArray(email) && email[0]) return String(email[0]);

  if (typeof data.detail === 'string') return data.detail;

  return 'Invalid OTP, try again';

};



const Step1Account = ({ form, onChange, onNext }: Step1AccountProps) => {

  const { login } = useAuth();

  const [otp, setOtp] = useState('');

  const [otpSent, setOtpSent] = useState(false);

  const [sending, setSending] = useState(false);

  const [verifying, setVerifying] = useState(false);

  const [resendIn, setResendIn] = useState(0);

  const [otpError, setOtpError] = useState(false);

  const [error, setError] = useState('');

  const verifyLockRef = useRef(false);



  useEffect(() => {

    if (resendIn <= 0) return;

    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);

    return () => window.clearTimeout(timer);

  }, [resendIn]);



  const handleSendOtp = async () => {

    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {

      setError('Enter a valid email address.');

      return;

    }

    setError('');

    setOtpError(false);

    setSending(true);

    try {

      await sendOwnerOtp(form.email.trim().toLowerCase());

      setOtpSent(true);

      setResendIn(60);

      setOtp('');

    } catch {

      setError('Failed to send OTP. Please try again.');

    } finally {

      setSending(false);

    }

  };



  const handleVerifyOtp = useCallback(

    async (code: string) => {

      if (verifyLockRef.current || code.length !== 6) return;

      verifyLockRef.current = true;

      setOtpError(false);

      setError('');

      setVerifying(true);

      try {

        const email = form.email.trim().toLowerCase();

        const { data } = await verifyOwnerOtp(email, code);



        if (data.approval_status === 'pending') {

          setError('Your application is already under review. Check your email for updates.');

          return;

        }



        if (data.approval_status === 'approved') {

          login(data.access, data.refresh, data.user);

          window.location.href = data.user.redirect_to || '/restaurant-panel';

          return;

        }



        login(data.access, data.refresh, data.user);

        onChange({ email, otpVerified: true });

      } catch (err) {

        setOtpError(true);

        setError(parseVerifyError(err));

      } finally {

        verifyLockRef.current = false;

        setVerifying(false);

      }

    },

    [form.email, login, onChange],

  );



  const canNext = step1Schema.safeParse({

    email: form.email,

    otpVerified: form.otpVerified,

    fullName: form.fullName,

    phone: form.phone,

  }).success;



  return (

    <div className="space-y-5">

      <div>

        <h2 className="text-[22px] font-bold text-foreground">Let&apos;s start with your account</h2>

        <p className="mt-1 text-sm text-muted-foreground">

          We&apos;ll send a one-time password to verify your email

        </p>

      </div>



      <div>

        <Label htmlFor="email">Email address</Label>

        <div className="relative mt-1">

          <Input

            id="email"

            type="email"

            value={form.email}

            disabled={form.otpVerified}

            onChange={(e) => onChange({ email: e.target.value })}

            className={cn('pr-32 focus-visible:ring-primary', form.otpVerified && 'border-green-400 pr-10')}

          />

          {form.otpVerified ? (

            <CheckCircle2 className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-green-600" />

          ) : (

            <Button

              type="button"

              size="sm"

              className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 bg-primary px-3 text-xs hover:bg-primary/90"

              disabled={sending || (resendIn > 0 && otpSent)}

              onClick={handleSendOtp}

            >

              {sending ? (

                <Loader2 className="h-4 w-4 animate-spin" />

              ) : resendIn > 0 && otpSent ? (

                `Resend (${resendIn}s)`

              ) : otpSent ? (

                'Resend OTP'

              ) : (

                'Send OTP'

              )}

            </Button>

          )}

        </div>

        {form.otpVerified ? (

          <p className="mt-1 text-xs font-medium text-green-600">Email verified ✓</p>

        ) : null}

      </div>



      {otpSent && !form.otpVerified ? (

        <div className="space-y-3">

          <Label>Enter the 6-digit OTP sent to {form.email}</Label>

          <OtpInput

            value={otp}

            onChange={setOtp}

            onComplete={handleVerifyOtp}

            disabled={verifying}

            error={otpError}

          />

          <div className="flex flex-col items-center gap-2">

            {verifying ? (

              <p className="text-xs text-muted-foreground">Verifying…</p>

            ) : (

              <Button

                type="button"

                size="sm"

                variant="outline"

                disabled={otp.length !== 6}

                onClick={() => handleVerifyOtp(otp)}

              >

                Verify OTP

              </Button>

            )}

            {error ? <p className="text-center text-sm text-red-500">{error}</p> : null}

          </div>

        </div>

      ) : null}



      {error && !otpSent ? <p className="text-sm text-red-500">{error}</p> : null}



      <div>

        <Label htmlFor="fullName">Full Name</Label>

        <Input

          id="fullName"

          value={form.fullName}

          onChange={(e) => onChange({ fullName: e.target.value })}

          className="mt-1 focus-visible:ring-primary"

        />

      </div>



      <div>

        <Label htmlFor="phone">Phone Number</Label>

        <div className="mt-1 flex">

          <span className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground">

            +91

          </span>

          <Input

            id="phone"

            inputMode="numeric"

            maxLength={10}

            value={form.phone}

            onChange={(e) => onChange({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}

            className="rounded-l-none focus-visible:ring-primary"

          />

        </div>

      </div>



      <div className="flex gap-3 pt-2">

        <Button type="button" className="ml-auto bg-primary hover:bg-primary/90" disabled={!canNext} onClick={onNext}>

          Next

        </Button>

      </div>

    </div>

  );

};



export default Step1Account;

