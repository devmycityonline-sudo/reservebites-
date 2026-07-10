import { useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Loader2, Mail, Timer } from 'lucide-react';

import OtpInput from '@/components/restaurant-register/OtpInput';
import { getApiErrorMessage, getRateLimitRetryMessage } from '@/lib/apiErrors';

type OwnerOtpVerifyCardProps = {
  initialEmail?: string;
  title: string;
  subtitle: string;
  verifyButtonLabel?: string;
  onSendOtp: (email: string) => Promise<void>;
  onVerifyOtp: (email: string, otp: string) => Promise<void>;
  footer?: ReactNode;
  emailReadOnly?: boolean;
};

const OwnerOtpVerifyCard = ({
  initialEmail = '',
  title,
  subtitle,
  verifyButtonLabel = 'Verify & Continue',
  onSendOtp,
  onVerifyOtp,
  footer,
  emailReadOnly = false,
}: OwnerOtpVerifyCardProps) => {
  const [email, setEmail] = useState(initialEmail);
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpResetKey, setOtpResetKey] = useState(0);
  const emailRef = useRef(initialEmail);
  const otpRef = useRef('');
  const verifyLock = useRef(false);

  const startResend = () => {
    setResendIn(60);
    const timer = setInterval(() => {
      setResendIn((seconds) => {
        if (seconds <= 1) {
          clearInterval(timer);
          return 0;
        }
        return seconds - 1;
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
      await onSendOtp(normalized);
      emailRef.current = normalized;
      setEmail(normalized);
      setOtpSent(true);
      otpRef.current = '';
      setOtp('');
      setOtpResetKey((key) => key + 1);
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
      await onVerifyOtp(emailToUse, otpString);
    } catch (err) {
      setOtpError(true);
      const rateLimit = getRateLimitRetryMessage(err);
      if (rateLimit) {
        setError(rateLimit);
      } else if (axios.isAxiosError(err)) {
        setOtpResetKey((key) => key + 1);
        otpRef.current = '';
        setOtp('');
        setError(getApiErrorMessage(err, 'Invalid or expired verification code.'));
      } else {
        setError('Verification failed. Try again.');
      }
    } finally {
      verifyLock.current = false;
      setVerifying(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-orange-100/80 bg-white shadow-xl shadow-orange-100/50">
      <div className="bg-gradient-to-r from-primary to-orange-500 px-6 py-4">
        <p className="text-sm font-bold text-white">ReserveBites Partner</p>
        <p className="text-[10px] font-medium uppercase tracking-wider text-white/70">Email verification</p>
      </div>

      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-2">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${
              !otpSent ? 'bg-primary text-white' : 'bg-green-100 text-green-700'
            }`}
          >
            {otpSent ? '✓' : '1'}
          </div>
          <div className={`h-0.5 flex-1 rounded transition-colors ${otpSent ? 'bg-primary' : 'bg-orange-100'}`} />
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${
              otpSent ? 'bg-primary text-white' : 'bg-orange-100 text-muted-foreground'
            }`}
          >
            2
          </div>
        </div>

        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {otpSent ? `Code sent to ${email}` : subtitle}
        </p>

        <div className="mt-6 space-y-4">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="email"
              value={email}
              readOnly={emailReadOnly && Boolean(initialEmail)}
              disabled={(otpSent && verifying) || (emailReadOnly && Boolean(initialEmail))}
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && !otpSent && void handleSend()}
              placeholder="Email address"
              className="w-full border-0 border-b-2 border-gray-200 bg-transparent py-2.5 pl-7 text-sm outline-none transition-colors focus:border-primary disabled:opacity-70"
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
                onClick={() => void handleSend()}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 disabled:opacity-60"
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
                <OtpInput
                  resetKey={otpResetKey}
                  error={otpError}
                  disabled={verifying}
                  onChange={(value) => {
                    otpRef.current = value;
                    setOtp(value);
                  }}
                />
                <button
                  type="button"
                  disabled={resendIn > 0 || sending}
                  onClick={() => void handleSend()}
                  className="flex w-full items-center justify-center gap-1.5 text-sm text-primary disabled:text-muted-foreground"
                >
                  <Timer className="h-3.5 w-3.5" />
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                </button>
                <button
                  type="button"
                  disabled={verifying || otp.replace(/\D/g, '').length !== 6}
                  onClick={() => void handleVerify()}
                  className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 disabled:opacity-60"
                >
                  {verifying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      {verifyButtonLabel}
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

          {footer}
        </div>
      </div>
    </div>
  );
};

export default OwnerOtpVerifyCard;
