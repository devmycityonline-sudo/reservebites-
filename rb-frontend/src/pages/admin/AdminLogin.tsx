import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Loader2, Shield } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import OtpInput from '@/components/restaurant-register/OtpInput';
import { useAuth } from '@/context/AuthContext';
import { loginAdminWithOtp, sendAdminOtp } from '@/services/adminAuthService';

const AdminLogin = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading, user } = useAuth();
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

  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) {
      if (user?.role === 'super_admin') {
        navigate('/admin', { replace: true });
      } else if (user?.role === 'area_admin') {
        navigate('/admin/restaurants/pending', { replace: true });
      }
    }
  }, [isAuthenticated, isLoading, navigate, user?.role]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50/80 via-[#f8f6f4] to-white">
        <div className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-white px-5 py-4 shadow-lg shadow-orange-100/40">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <p className="text-sm font-medium text-slate-700">Loading admin access...</p>
        </div>
      </div>
    );
  }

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
      setError('Enter your admin email.');
      return;
    }
    setError('');
    setSending(true);
    try {
      await sendAdminOtp(normalized);
      emailRef.current = normalized;
      setEmail(normalized);
      setOtpSent(true);
      otpRef.current = '';
      setOtp('');
      setOtpResetKey((k) => k + 1);
      startResend();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as { email?: string[] };
        setError(body?.email?.[0] || 'Failed to send OTP.');
      } else {
        setError('Failed to send OTP.');
      }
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
      const { data } = await loginAdminWithOtp(emailToUse, otpString);
      if (data.user.role !== 'super_admin' && data.user.role !== 'area_admin') {
        setError('Access denied. Admin credentials required.');
        return;
      }
      login(data.access, data.refresh, data.user);
      if (data.user.role === 'area_admin') {
        navigate('/admin/restaurants/pending');
      } else {
        navigate(data.user.redirect_to || '/admin');
      }
    } catch (err) {
      setOtpError(true);
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as { otp?: string[]; email?: string[]; detail?: string };
        setError(body?.otp?.[0] || body?.email?.[0] || body?.detail || 'Invalid OTP.');
      } else {
        setError('Verification failed.');
      }
    } finally {
      verifyLock.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50/80 via-[#f8f6f4] to-white px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-16 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -left-20 bottom-12 h-64 w-64 rounded-full bg-orange-200/40 blur-3xl" />
      </div>

      <div className="relative w-full max-w-[460px] rounded-2xl border border-orange-100 bg-white p-8 shadow-xl shadow-orange-100/50">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Shield className="h-6 w-6" />
          </span>
          <h1 className="font-heading text-xl font-bold text-foreground">Super Admin Panel</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in with your admin email and OTP</p>
        </div>

        {!otpSent ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Admin email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="admin@reservebites.com"
                className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Send OTP
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-center text-sm text-muted-foreground">
              Enter the 6-digit code sent to <strong>{email}</strong>
            </p>
            <OtpInput
              resetKey={otpResetKey}
              error={otpError}
              onChange={(value) => {
                otpRef.current = value;
                setOtp(value);
              }}
              onComplete={handleVerify}
            />
            {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
            <button
              type="button"
              onClick={handleVerify}
              disabled={loading || otp.replace(/\D/g, '').length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Verify &amp; enter admin panel
            </button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => { setOtpSent(false); setError(''); }} className="text-muted-foreground hover:text-primary">
                Change email
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={resendIn > 0 || sending}
                className="font-medium text-primary disabled:text-muted-foreground"
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
              </button>
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link to="/restaurant" className="hover:text-primary">← Back to partner home</Link>
        </p>
      </div>
    </div>
  );
};

export default AdminLogin;
