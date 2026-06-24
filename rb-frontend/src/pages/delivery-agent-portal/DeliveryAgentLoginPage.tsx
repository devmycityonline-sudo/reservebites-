import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/context/AuthContext';
import { deliveryAgentPortalApi } from '@/services/deliveryAgentPortalApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

const DeliveryAgentLoginPage = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading, user } = useAuth();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (!isLoading && isAuthenticated && user?.role === 'delivery_agent') {
      deliveryAgentPortalApi
        .me()
        .then((res) => {
          navigate(
            res.data.status === 'approved' ? '/delivery-agent/home' : '/delivery-agent/dashboard',
            { replace: true },
          );
        })
        .catch(() => navigate('/delivery-agent/dashboard', { replace: true }));
    }
  }, [isAuthenticated, isLoading, navigate, user?.role]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const parseError = (err: unknown) => {
    if (!axios.isAxiosError(err) || !err.response?.data) return 'Something went wrong';
    const data = err.response.data as Record<string, string | string[]>;
    if (typeof data.detail === 'string') return data.detail;
    const first = Object.values(data)[0];
    return Array.isArray(first) ? first[0] : String(first);
  };

  const handleSendOtp = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Enter a valid email');
      return;
    }
    setSending(true);
    try {
      await deliveryAgentPortalApi.sendOtp(email.trim().toLowerCase());
      setStep('otp');
      setResendIn(30);
      toast.success('OTP sent to your email');
    } catch (err) {
      toast.error(parseError(err));
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    if (otp.length !== 6) {
      toast.error('Enter 6-digit OTP');
      return;
    }
    setVerifying(true);
    try {
      const { data } = await deliveryAgentPortalApi.verifyOtp(email.trim().toLowerCase(), otp);
      login(data.access, data.refresh, data.user);
      navigate(data.user.redirect_to || '/delivery-agent/dashboard', { replace: true });
      toast.success('Welcome back!');
    } catch (err) {
      toast.error(parseError(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-white px-4 py-10">
      <div className="mx-auto max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-3xl font-extrabold text-[#E23744]">ReserveBites</p>
          <h1 className="mt-3 text-xl font-bold text-gray-900">Delivery Partner Login</h1>
          <p className="mt-1 text-sm text-gray-500">Sign in with email OTP</p>
        </div>

        {step === 'email' ? (
          <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-12 rounded-xl"
              />
            </div>
            <Button
              onClick={handleSendOtp}
              disabled={sending}
              className="h-12 w-full rounded-xl bg-[#E23744] text-base font-semibold text-white hover:bg-[#cb2f3b]"
            >
              {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Send OTP
            </Button>
          </div>
        ) : (
          <div className="space-y-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-center text-sm text-gray-600">
              OTP sent to <strong className="text-gray-900">{email}</strong>
            </p>

            <div className="flex justify-center">
              <InputOTP maxLength={6} value={otp} onChange={(v) => setOtp(v.replace(/\D/g, ''))} autoFocus>
                <InputOTPGroup className="gap-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <InputOTPSlot
                      key={i}
                      index={i}
                      className="h-12 w-10 rounded-lg border-2 border-gray-200 text-lg font-bold data-[active=true]:border-[#E23744]"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            <Button
              onClick={handleVerify}
              disabled={verifying || otp.length !== 6}
              className="h-12 w-full rounded-xl bg-[#E23744] text-base font-semibold text-white hover:bg-[#cb2f3b]"
            >
              {verifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Verify & Login
            </Button>

            <div className="flex items-center justify-between text-sm">
              <button type="button" className="text-gray-500 hover:text-gray-800" onClick={() => setStep('email')}>
                Change email
              </button>
              <button
                type="button"
                disabled={resendIn > 0 || sending}
                className="font-medium text-[#E23744] disabled:text-gray-400"
                onClick={handleSendOtp}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
              </button>
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-gray-600">
          <Link to="/delivery-agent" className="text-gray-500 hover:text-gray-800">← Back to home</Link>
          <span className="mx-2">·</span>
          New partner?{' '}
          <Link to="/delivery-agent/register" className="font-semibold text-[#E23744] hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};

export default DeliveryAgentLoginPage;
