import { useRef, useState } from 'react';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChefHat, FileText, Loader2, LogOut, Mail, ShieldCheck, Sparkles, Store, Timer, UtensilsCrossed } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import OtpInput from '@/components/restaurant-register/OtpInput';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { sendOwnerOtp, verifyOwnerOtp } from '@/services/ownerRegisterService';
import { saasBillingApi } from '@/services/saasBillingApi';
import type { OwnerVerifyResponse } from '@/types/restaurantRegister';

type OtpGateProps = {
  onVerified: (data: OwnerVerifyResponse, email: string) => void;
};

const OtpGate = ({ onVerified }: OtpGateProps) => {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const trialConfigQuery = useQuery({
    queryKey: ['saas-trial-config'],
    queryFn: () => saasBillingApi.getTrialConfig(),
    staleTime: 5 * 60_000,
  });
  const trialDays = trialConfigQuery.data?.trial_period_days;
  const TRUST = [
    trialDays != null ? `${trialDays}-day free trial` : 'Free trial on signup',
    'Go live in 48 hrs',
    'Weekly payouts',
  ];
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpResetKey, setOtpResetKey] = useState(0);
  const emailRef = useRef('');
  const otpRef = useRef('');
  const verifyLock = useRef(false);
  const isOwner = isAuthenticated && user?.role === 'restaurant_owner';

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
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Enter a valid email address');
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
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to send OTP. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    const otpString = otpRef.current.replace(/\D/g, '').slice(0, 6);
    const emailToUse = emailRef.current || email.trim().toLowerCase();
    if (otpString.length !== 6 || verifyLock.current) return;
    verifyLock.current = true;
    setVerifying(true);
    setOtpError(false);
    setError('');
    try {
      const { data } = await verifyOwnerOtp(emailToUse, otpString);
      if (data.approval_status === 'pending') {
        setError('Your application is already under review.');
        return;
      }
      if (data.approval_status === 'approved') {
        window.location.href = data.user.redirect_to || '/restaurant-panel';
        return;
      }
      onVerified(data, emailToUse);
    } catch (err) {
      setOtpError(true);
      if (axios.isAxiosError(err)) {
        const d = err.response?.data as Record<string, unknown>;
        const otpMsg = Array.isArray(d?.otp) ? String(d.otp[0]) : null;
        if (!otpMsg?.toLowerCase().includes('already used')) {
          setOtpResetKey((k) => k + 1);
          otpRef.current = '';
          setOtp('');
        }
        setError(
          getApiErrorMessage(
            err,
            'Invalid OTP. Use the latest code or click Resend OTP.',
          ),
        );
      } else {
        setError('Verification failed. Try again.');
      }
    } finally {
      verifyLock.current = false;
      setVerifying(false);
    }
  };

  return (
    <div className="restaurant-partner-auth relative min-h-screen overflow-hidden bg-[#f8f6f4]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-50/90 via-[#f8f6f4] to-white" />
        <div className="absolute -right-32 top-20 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -left-24 bottom-10 h-72 w-72 rounded-full bg-orange-200/30 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-8 lg:flex-row lg:items-center lg:gap-12 lg:px-8 lg:py-12">
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="hidden flex-1 lg:block"
        >
          <Link to="/restaurant" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
            ← Back to partner home
          </Link>
          {isOwner ? (
            <div className="mb-6 flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/restaurant/application')}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-orange-200 hover:text-primary"
              >
                <FileText className="h-3.5 w-3.5" />
                View applications
              </button>
              <button
                type="button"
                onClick={() => void logout('/restaurant')}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-red-200 hover:text-red-500"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          ) : null}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2d1810] via-[#1a1008] to-[#0f0f0f] p-8 shadow-xl shadow-orange-200/40">
            <div className="mb-8 flex justify-center gap-6 opacity-30">
              <Store className="h-14 w-14 text-orange-300" strokeWidth={1.25} />
              <ChefHat className="h-14 w-14 text-orange-300" strokeWidth={1.25} />
              <UtensilsCrossed className="h-14 w-14 text-orange-300" strokeWidth={1.25} />
            </div>
            <div className="text-white">
              <p className="text-sm font-medium text-white/80">Join 10,000+ partners</p>
              <h2 className="mt-2 font-heading text-3xl font-bold leading-tight">
                List your restaurant on ReserveBites
              </h2>
              <ul className="mt-6 space-y-2">
                {TRUST.map((t) => (
                  <li key={t} className="flex items-center gap-2 text-sm text-white/90">
                    <ShieldCheck className="h-4 w-4 text-orange-300" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="w-full lg:max-w-[440px] lg:shrink-0"
        >
          <div className="overflow-hidden rounded-2xl border border-orange-100/80 bg-white shadow-xl shadow-orange-100/50">
            <div className="bg-gradient-to-r from-primary to-orange-500 px-6 py-4">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                  <Sparkles className="h-4 w-4 text-white" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">ReserveBites</p>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-white/70">Partner registration</p>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8">
              {isOwner ? (
                <div className="mb-4 flex flex-wrap gap-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => navigate('/restaurant/application')}
                    className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-orange-200 hover:text-primary"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    View applications
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout('/restaurant')}
                    className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-red-200 hover:text-red-500"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </div>
              ) : null}
              <div className="mb-6 flex items-center gap-2">
                <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${!otpSent ? 'bg-primary text-white' : 'bg-green-100 text-green-700'}`}>
                  {otpSent ? '✓' : '1'}
                </div>
                <div className={`h-0.5 flex-1 rounded transition-colors ${otpSent ? 'bg-primary' : 'bg-orange-100'}`} />
                <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${otpSent ? 'bg-primary text-white' : 'bg-orange-100 text-muted-foreground'}`}>
                  2
                </div>
              </div>

              <h1 className="text-xl font-bold text-foreground">Create your partner account</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {otpSent ? 'Almost there — verify your email' : 'Enter your email to get started'}
              </p>

              <div className="mt-6 space-y-4">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="email"
                    value={email}
                    disabled={otpSent && verifying}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !otpSent && handleSend()}
                    placeholder="Email address"
                    className="w-full border-0 border-b-2 border-gray-200 bg-transparent py-2.5 pl-7 text-sm outline-none transition-colors focus:border-primary"
                  />
                </div>

                <AnimatePresence mode="wait">
                  {!otpSent ? (
                    <motion.button
                      key="send"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      type="button"
                      disabled={sending}
                      onClick={handleSend}
                      className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 hover:shadow-primary/35 disabled:opacity-60"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          Send OTP
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </>
                      )}
                    </motion.button>
                  ) : (
                    <motion.div
                      key="otp"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-4 overflow-hidden border-t border-orange-50 pt-4"
                    >
                      <p className="text-center text-sm text-muted-foreground">
                        Code sent to <strong className="text-foreground">{email}</strong>
                      </p>
                      <OtpInput
                        resetKey={otpResetKey}
                        error={otpError}
                        disabled={verifying}
                        onChange={(v) => {
                          otpRef.current = v;
                          setOtp(v);
                        }}
                      />
                      <button
                        type="button"
                        disabled={resendIn > 0 || sending}
                        onClick={handleSend}
                        className="flex w-full items-center justify-center gap-1.5 text-sm text-primary disabled:text-muted-foreground"
                      >
                        <Timer className="h-3.5 w-3.5" />
                        {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                      </button>
                      <button
                        type="button"
                        disabled={verifying || otp.replace(/\D/g, '').length !== 6}
                        onClick={handleVerify}
                        className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 disabled:opacity-60"
                      >
                        {verifying ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            Verify & Continue
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                          </>
                        )}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {error ? (
                    <motion.p
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-600"
                    >
                      {error}
                    </motion.p>
                  ) : null}
                </AnimatePresence>

                <div className="flex items-center gap-3 py-1">
                  <div className="h-px flex-1 bg-orange-100" />
                  <span className="text-xs text-muted-foreground">or</span>
                  <div className="h-px flex-1 bg-orange-100" />
                </div>
                <p className="text-center text-sm text-muted-foreground">
                  Already registered?{' '}
                  <Link to="/restaurant/login" className="font-semibold text-primary hover:underline">
                    Login →
                  </Link>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2 lg:hidden">
            {TRUST.map((t) => (
              <span key={t} className="rounded-full border border-orange-100 bg-white px-3 py-1 text-xs text-muted-foreground shadow-sm">
                {t}
              </span>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default OtpGate;