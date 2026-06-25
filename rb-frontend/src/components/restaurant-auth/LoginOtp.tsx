import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Clock, Loader2, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import OtpInput from '@/components/restaurant-auth/OtpInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { getRegistrationStatus, loginRestaurantWithOtp, sendOwnerOtp } from '@/services/ownerRegisterService';
<<<<<<< HEAD
import type { AuthUser } from '@/types/auth';
=======
import { toast } from 'sonner';
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365

type LoginStatus = 'idle' | 'pending' | 'rejected' | 'approved';

type LoginOtpProps = {
  onSwitchRegister: () => void;
  onResubmit: (email: string, submittedAt?: string | null) => void;
  onAuthenticated?: (user: AuthUser) => void;
};

const LoginOtp = ({ onSwitchRegister, onResubmit, onAuthenticated }: LoginOtpProps) => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<LoginStatus>('idle');
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [otpError, setOtpError] = useState(false);
  const verifyLockRef = useRef(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const handleSendOtp = async () => {
    if (!email) {
      setError('Enter your email.');
      return;
    }
    setError('');
    setStatus('idle');
    setSending(true);
    try {
      await sendOwnerOtp(email.trim().toLowerCase());
      setOtpSent(true);
      setResendIn(60);
    } catch (err) {
      const message = getApiErrorMessage(err, 'Failed to send OTP.');
      setError(message);
      toast.error(message);
    } finally {
      setSending(false);
    }
  };

  const handleVerify = useCallback(
    async (code: string) => {
      if (verifyLockRef.current || code.length !== 6) return;
      verifyLockRef.current = true;
      setOtpError(false);
      setError('');
      setLoading(true);
      try {
        const normalizedEmail = email.trim().toLowerCase();
        const { data } = await loginRestaurantWithOtp(normalizedEmail, code);
        login(data.access, data.refresh, data.user);
        onAuthenticated?.(data.user);

        if (data.approval_status === 'approved') {
          navigate(data.user.redirect_to || '/restaurant-panel');
          return;
        }

        if (data.approval_status === 'pending') {
          try {
            const { data: regStatus } = await getRegistrationStatus();
            setSubmittedAt(regStatus.submitted_at);
          } catch {
            /* ignore */
          }
          setStatus('pending');
          return;
        }

        if (data.approval_status === 'rejected') {
          setRejectionReason(data.rejection_reason || 'Not specified');
          setStatus('rejected');
          return;
        }

        if (data.needs_registration) {
          onSwitchRegister();
          return;
        }

        navigate(data.user.redirect_to || '/restaurant-panel');
      } catch (err) {
        setOtpError(true);
        if (axios.isAxiosError(err)) {
          const st = err.response?.status;
          const body = err.response?.data as {
            approval_status?: string;
            rejection_reason?: string;
            detail?: string;
            error?: string;
            message?: string;
            otp?: string[];
            email?: string[];
          };
          if (st === 403 && body?.approval_status === 'pending') {
            setStatus('pending');
            return;
          }
          if (st === 403 && body?.approval_status === 'rejected') {
            setRejectionReason(body.rejection_reason || 'Not specified');
            setStatus('rejected');
            return;
          }
          const message = getApiErrorMessage(err, 'Invalid OTP, try again');
          setError(message);
          toast.error(message);
          return;
        }
        const message = 'Something went wrong.';
        setError(message);
        toast.error(message);
      } finally {
        verifyLockRef.current = false;
        setLoading(false);
      }
    },
    [email, login, navigate, onAuthenticated, onSwitchRegister],
  );

  if (status === 'pending') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <Clock className="h-5 w-5" />
            Application under review
          </div>
          <p>
            We&apos;re reviewing your application. You&apos;ll receive an email at{' '}
            <strong>{email}</strong> once approved.
          </p>
          {submittedAt ? (
            <p className="mt-2 text-xs text-amber-800">
              Submitted on: {new Date(submittedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  if (status === 'rejected') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <XCircle className="h-5 w-5" />
            Application not approved
          </div>
          <p>Reason: {rejectionReason}</p>
          <p className="mt-2">Need help? Contact support@reservebites.com</p>
        </div>
        <Button
          type="button"
          className="w-full bg-primary hover:bg-primary/90"
          onClick={() => onResubmit(email, submittedAt)}
        >
          Edit &amp; Resubmit
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold">Welcome back</h2>
        <p className="mt-1 text-sm text-muted-foreground">Login to your restaurant dashboard</p>
      </div>

      <div>
        <Label htmlFor="login-email">Email address</Label>
        <div className="relative mt-1">
          <Input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="pr-32 focus-visible:ring-primary"
          />
          <Button
            type="button"
            size="sm"
            className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 bg-primary px-3 text-xs hover:bg-primary/90"
            disabled={sending || resendIn > 0}
            onClick={handleSendOtp}
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : resendIn > 0 ? (
              `Resend OTP (${resendIn}s)`
            ) : (
              'Send OTP'
            )}
          </Button>
        </div>
      </div>

      {otpSent ? (
        <div className="space-y-3">
          <Label>Enter the 6-digit OTP sent to {email}</Label>
          <OtpInput value={otp} onChange={setOtp} onComplete={handleVerify} disabled={loading} error={otpError} />
          <div className="flex flex-col items-center gap-2">
            {loading ? (
              <p className="text-xs text-muted-foreground">Signing in…</p>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={otp.length !== 6}
                onClick={() => handleVerify(otp)}
              >
                Verify &amp; Sign In
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      ) : null}

      <p className="text-center text-sm text-muted-foreground">
        New partner?{' '}
        <button type="button" className="font-semibold text-primary hover:underline" onClick={onSwitchRegister}>
          Register your restaurant →
        </button>
      </p>
    </div>
  );
};

export default LoginOtp;
