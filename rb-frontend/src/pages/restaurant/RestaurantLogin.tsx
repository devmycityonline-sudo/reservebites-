import { useRef, useState } from 'react';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import OtpInput from '@/components/restaurant-register/OtpInput';
import { useAuth } from '@/context/AuthContext';
import { getOwnerApplications, loginRestaurantWithOtp, sendOwnerOtp } from '@/services/ownerRegisterService';

const RestaurantLogin = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpResetKey, setOtpResetKey] = useState(0);
  const emailRef = useRef('');
  const otpRef = useRef('');
  const verifyLock = useRef(false);

  const startResend = () => {
    setResendIn(60);
    const t = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) {
          clearInterval(t);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const handleSend = async () => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError('Enter your email.');
      return;
    }
    setError('');
    setSending(true);
    try {
      await sendOwnerOtp(normalized);
      emailRef.current = normalized;
      setEmail(normalized);
      setOtpSent(true);
      otpRef.current = '';
      setOtp('');
      setOtpResetKey((k) => k + 1);
      startResend();
    } catch {
      setError('Failed to send OTP.');
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    const otpString = otpRef.current.replace(/\D/g, '').slice(0, 6);
    const emailToUse = emailRef.current || email.trim().toLowerCase();
    if (verifyLock.current || otpString.length !== 6) return;
    verifyLock.current = true;
    setLoading(true);
    setOtpError(false);
    setError('');
    try {
      const { data } = await loginRestaurantWithOtp(emailToUse, otpString);
      login(data.access, data.refresh, data.user);

      if (data.needs_registration === true && !data.approval_status) {
        navigate('/restaurant/register');
        return;
      }
      navigate('/restaurant/application');
      return;
    } catch (err) {
      setOtpError(true);
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as {
          detail?: string;
          otp?: string[];
        };
        setError(body?.otp?.[0] || body?.detail || 'Invalid OTP.');
        return;
      }
      setError('Something went wrong.');
    } finally {
      verifyLock.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50/80 via-[#f8f6f4] to-white px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-16 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -left-20 bottom-12 h-64 w-64 rounded-full bg-orange-200/30 blur-3xl" />
      </div>
      <div className="relative w-full max-w-[460px] rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-6 flex justify-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">RB</span>
        </div>

        <h1 className="text-center text-xl font-bold">Welcome back</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Login to your ReserveBites partner account
        </p>

        <div className="mt-8 space-y-4">
          {!otpSent ? (
            <>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full border-0 border-b-2 border-gray-200 bg-transparent py-2 text-sm outline-none focus:border-primary"
              />
              <button
                type="button"
                disabled={sending}
                onClick={handleSend}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary/90"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send OTP'}
              </button>
            </>
          ) : (
            <>
              <p className="text-center text-sm text-muted-foreground">
                Enter OTP sent to <strong>{email}</strong>
              </p>
              <OtpInput
                resetKey={otpResetKey}
                error={otpError}
                disabled={loading}
                onChange={(v) => {
                  otpRef.current = v;
                  setOtp(v);
                }}
              />
              <button
                type="button"
                disabled={resendIn > 0 || sending}
                onClick={handleSend}
                className="w-full text-center text-sm text-primary disabled:text-muted-foreground"
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
              </button>
              <button
                type="button"
                disabled={loading || otp.replace(/\D/g, '').length !== 6}
                onClick={handleVerify}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-white"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify & Login'}
              </button>
            </>
          )}
          {error ? <p className="text-center text-sm text-red-500">{error}</p> : null}
        </div>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          New partner?{' '}
          <Link to="/restaurant/register" className="font-semibold text-primary hover:underline">
            Register your restaurant →
          </Link>
        </p>
      </div>
    </div>
  );
};

export default RestaurantLogin;
