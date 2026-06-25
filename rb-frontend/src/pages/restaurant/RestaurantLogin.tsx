import { useNavigate } from 'react-router-dom';

<<<<<<< HEAD
import LoginOtp from '@/components/restaurant-auth/LoginOtp';
import { syncOwnerSessionFromAuthUser } from '@/services/restaurantService';

const RestaurantLogin = () => {
  const navigate = useNavigate();
=======
import OtpInput from '@/components/restaurant-register/OtpInput';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/apiErrors';
import { getOwnerApplications, loginRestaurantWithOtp, sendOwnerOtp } from '@/services/ownerRegisterService';
import { toast } from 'sonner';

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
    } catch (err) {
      const message = getApiErrorMessage(err, 'Failed to send OTP.');
      setError(message);
      toast.error(message);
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
      const message = getApiErrorMessage(err, 'Invalid OTP.');
      setError(message);
      toast.error(message);
    } finally {
      verifyLock.current = false;
      setLoading(false);
    }
  };
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50/80 via-[#f8f6f4] to-white px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-16 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -left-20 bottom-12 h-64 w-64 rounded-full bg-orange-200/30 blur-3xl" />
      </div>
      <div className="relative w-full max-w-[460px] rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-6 flex justify-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">
            RB
          </span>
        </div>

        <LoginOtp
          onSwitchRegister={() => navigate('/restaurant/register')}
          onResubmit={(email) => navigate('/restaurant/register', { state: { email } })}
          onAuthenticated={(user) => syncOwnerSessionFromAuthUser(user)}
        />
      </div>
    </div>
  );
};

export default RestaurantLogin;
