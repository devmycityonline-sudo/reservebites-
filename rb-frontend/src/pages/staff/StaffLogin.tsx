import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios, { type AxiosError } from 'axios';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';

import { getApiBaseUrl } from '@/lib/apiConfig';
import {
  clearStaffSession,
  getStaffAccessToken,
  getStaffBranchCode,
  getStaffRestaurantSlug,
  saveStaffSession,
  type StaffLoginBranding,
  type StaffLoginData,
} from '@/lib/staffAuth';
import { cn } from '@/lib/utils';

const PRIMARY = '#E8441A';
const PRIMARY_DARK = '#C0392B';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
};

type FieldErrors = {
  username?: string;
  password?: string;
};

const CUBE_FACES = [
  { face: 'front', icon: '🧾', label: 'Orders' },
  { face: 'back', icon: '🪑', label: 'Tables' },
  { face: 'left', icon: '👥', label: 'Staff' },
  { face: 'right', icon: '📋', label: 'Menu' },
  { face: 'top', icon: '📊', label: 'Reports' },
  { face: 'bottom', icon: '⚙️', label: 'Settings' },
] as const;

function validateUsername(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Required';
  if (trimmed.length < 3) return 'Username must be at least 3 characters';
  if (trimmed.length > 50) return 'Username must be at most 50 characters';
  if (/\s/.test(trimmed)) return 'Username cannot contain spaces';
  return undefined;
}

function validatePassword(value: string): string | undefined {
  if (!value) return 'Required';
  if (value.length < 6) return 'Password must be at least 6 characters';
  if (value.length > 128) return 'Password must be at most 128 characters';
  return undefined;
}

function resolveLoginError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiEnvelope<unknown>>;
    const status = axiosError.response?.status;
    const body = axiosError.response?.data;
    const apiMessage = body?.message || body?.error;

    if (!axiosError.response) {
      return 'Cannot connect to server. Check your internet connection.';
    }
    if (status === 401) {
      return 'Invalid username or password. Please try again.';
    }
    if (status === 403) {
      return (
        apiMessage ||
        'Your account has been deactivated. Contact your restaurant manager.'
      );
    }
    if (status === 429) {
      return 'Too many login attempts. Please wait 10 minutes before trying again.';
    }
    if (apiMessage) {
      return apiMessage;
    }
    return 'Something went wrong. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

function CubePageStyles() {
  return (
    <style>{`
      @keyframes dotGridMove {
        0% { background-position: 0 0; }
        100% { background-position: 48px 48px; }
      }
      @keyframes rotateCube {
        from { transform: rotateX(-15deg) rotateY(0deg); }
        to { transform: rotateX(-15deg) rotateY(360deg); }
      }
      @keyframes cubeSuccessSpin {
        from { transform: rotateX(-15deg) rotateY(0deg); }
        to { transform: rotateX(-15deg) rotateY(720deg); }
      }
      @keyframes shake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-6px); }
        40% { transform: translateX(6px); }
        60% { transform: translateX(-4px); }
        80% { transform: translateX(4px); }
      }
      @keyframes btnSpin {
        to { transform: rotate(360deg); }
      }

      .cube-page {
        background-color: #0D0D0D;
        background-image: radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px);
        background-size: 24px 24px;
        animation: dotGridMove 20s linear infinite;
      }
      .cube-page-glow {
        background: radial-gradient(ellipse at 50% 35%, rgba(232, 68, 26, 0.12) 0%, transparent 65%);
      }
      .cube-scene {
        perspective: 900px;
        width: 140px;
        height: 140px;
        cursor: pointer;
      }
      .cube-scene:hover .cube-inner:not(.cube-success) {
        animation-play-state: paused;
      }
      .cube-inner {
        width: 140px;
        height: 140px;
        position: relative;
        transform-style: preserve-3d;
        animation: rotateCube 12s linear infinite;
        will-change: transform;
      }
      .cube-inner.cube-success {
        animation: cubeSuccessSpin 0.8s ease-in-out forwards;
      }
      .cube-face {
        position: absolute;
        width: 140px;
        height: 140px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: rgba(232, 68, 26, 0.12);
        border: 1px solid rgba(232, 68, 26, 0.35);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        backface-visibility: hidden;
      }
      .cube-face-front {
        background: rgba(232, 68, 26, 0.22);
        transform: rotateY(0deg) translateZ(70px);
      }
      .cube-face-back { transform: rotateY(180deg) translateZ(70px); }
      .cube-face-left { transform: rotateY(-90deg) translateZ(70px); }
      .cube-face-right { transform: rotateY(90deg) translateZ(70px); }
      .cube-face-top { transform: rotateX(90deg) translateZ(70px); }
      .cube-face-bottom { transform: rotateX(-90deg) translateZ(70px); }
      .cube-face-icon { font-size: 32px; line-height: 1; }
      .cube-face-label {
        color: white;
        font-size: 11px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        letter-spacing: 0.02em;
      }
      .cube-glow-shadow {
        position: absolute;
        bottom: -18px;
        left: 50%;
        transform: translateX(-50%);
        width: 160px;
        height: 36px;
        background: rgba(232, 68, 26, 0.3);
        filter: blur(20px);
        border-radius: 50%;
        pointer-events: none;
      }
      .staff-input-shake {
        animation: shake 0.4s ease;
        border-color: #E8441A !important;
      }
      .staff-signin-btn:not(:disabled):hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 20px rgba(232, 68, 26, 0.4);
      }
      .staff-btn-spinner {
        display: inline-block;
        width: 18px;
        height: 18px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: white;
        border-radius: 50%;
        animation: btnSpin 0.7s linear infinite;
      }
      .staff-login-input:focus {
        border-color: #E8441A !important;
        box-shadow: 0 0 0 3px rgba(232, 68, 26, 0.2);
        outline: none;
      }
    `}</style>
  );
}

function BrandCube({ successSpin }: { successSpin: boolean }) {
  return (
    <div className="relative" style={{ marginBottom: 0 }}>
      <div className="cube-glow-shadow" aria-hidden />
      <div className="cube-scene">
        <div className={cn('cube-inner', successSpin && 'cube-success')}>
          {CUBE_FACES.map(({ face, icon, label }) => (
            <div key={face} className={cn('cube-face', `cube-face-${face}`)}>
              <span className="cube-face-icon" aria-hidden>
                {icon}
              </span>
              <span className="cube-face-label">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LoginSkeleton() {
  return (
    <div className="cube-page font-body relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden">
      <CubePageStyles />
      <div className="cube-page-glow pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative z-10 flex flex-col items-center">
        <div className="h-[140px] w-[140px] animate-pulse rounded-lg bg-white/5" />
        <div
          className="mt-7 w-[380px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.04] p-8"
          style={{ marginTop: 28 }}
        >
          <div className="mx-auto h-6 w-32 rounded bg-white/10" />
          <div className="mx-auto mt-4 h-5 w-48 rounded-full bg-white/10" />
          <div className="mt-6 space-y-4">
            <div className="h-[46px] rounded-[10px] bg-white/10" />
            <div className="h-[46px] rounded-[10px] bg-white/10" />
            <div className="h-12 rounded-[10px] bg-white/10" />
          </div>
        </div>
      </div>
    </div>
  );
}

const StaffLogin = () => {
  const navigate = useNavigate();
  const { restaurantSlug, branchCode } = useParams<{
    restaurantSlug: string;
    branchCode: string;
  }>();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('session') === 'expired';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(
    sessionExpired ? 'Session expired — please log in again.' : null,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<{ username: boolean; password: boolean }>({
    username: false,
    password: false,
  });
  const [branding, setBranding] = useState<StaffLoginBranding | null>(null);
  const [brandingLoading, setBrandingLoading] = useState(true);
  const [brandingError, setBrandingError] = useState<string | null>(null);
  const [shakeUsername, setShakeUsername] = useState(false);
  const [shakePassword, setShakePassword] = useState(false);
  const [cubeSuccessSpin, setCubeSuccessSpin] = useState(false);

  useEffect(() => {
    if (!restaurantSlug || !branchCode) {
      setBrandingError('This restaurant or branch was not found. Please check your login link with your manager.');
      setBrandingLoading(false);
      return;
    }

    const token = getStaffAccessToken();
    const storedSlug = getStaffRestaurantSlug();
    const storedCode = getStaffBranchCode();

    if (token) {
      if (storedSlug === restaurantSlug && storedCode === branchCode) {
        navigate('/restaurant-staff', { replace: true });
        return;
      }
      clearStaffSession();
    }

    let cancelled = false;

    const loadBranding = async () => {
      setBrandingLoading(true);
      setBrandingError(null);
      try {
        const { data } = await axios.get<ApiEnvelope<StaffLoginBranding>>(
          `${getApiBaseUrl()}/api/auth/staff-login-info/${restaurantSlug}/${branchCode}/`,
        );
        if (cancelled) return;
        if (!data.success) {
          setBrandingError(
            'This restaurant or branch was not found. Please check your login link with your manager.',
          );
          return;
        }
        setBranding(data.data);
      } catch (error) {
        if (cancelled) return;
        const attemptedUrl = `${getApiBaseUrl()}/api/auth/staff-login-info/${restaurantSlug}/${branchCode}/`;
        if (axios.isAxiosError(error)) {
          console.error('[StaffLogin] branding request failed', {
            url: attemptedUrl,
            status: error.response?.status,
            code: error.code,
            message: error.message,
          });
        } else {
          console.error('[StaffLogin] branding request failed', { url: attemptedUrl, error });
        }
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          setBrandingError(
            'This restaurant or branch was not found. Please check your login link with your manager.',
          );
        } else if (axios.isAxiosError(error) && !error.response) {
          setBrandingError('Cannot connect. Check your internet.');
        } else {
          setBrandingError(
            'This restaurant or branch was not found. Please check your login link with your manager.',
          );
        }
      } finally {
        if (!cancelled) {
          setBrandingLoading(false);
        }
      }
    };

    void loadBranding();
    return () => {
      cancelled = true;
    };
  }, [restaurantSlug, branchCode, navigate]);

  const triggerShake = useCallback((field: 'username' | 'password') => {
    if (field === 'username') {
      setShakeUsername(true);
      window.setTimeout(() => setShakeUsername(false), 400);
    } else {
      setShakePassword(true);
      window.setTimeout(() => setShakePassword(false), 400);
    }
  }, []);

  const runFieldValidation = useCallback((field: 'username' | 'password', value: string) => {
    const message = field === 'username' ? validateUsername(value) : validatePassword(value);
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
    return message;
  }, []);

  const handleUsernameBlur = () => {
    setTouched((prev) => ({ ...prev, username: true }));
    runFieldValidation('username', username);
  };

  const handlePasswordBlur = () => {
    setTouched((prev) => ({ ...prev, password: true }));
    runFieldValidation('password', password);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);

    if (!restaurantSlug || !branchCode) {
      return;
    }

    const usernameError = validateUsername(username);
    const passwordError = validatePassword(password);
    setFieldErrors({ username: usernameError, password: passwordError });
    setTouched({ username: true, password: true });

    if (usernameError) triggerShake('username');
    if (passwordError) triggerShake('password');

    if (usernameError || passwordError) {
      return;
    }

    setIsLoading(true);
    try {
      const { data } = await axios.post<ApiEnvelope<StaffLoginData>>(
        `${getApiBaseUrl()}/api/auth/login/staff/`,
        {
          username: username.trim(),
          password,
          restaurant_slug: restaurantSlug,
          branch_code: branchCode,
        },
      );

      if (!data.success || !data.data?.access) {
        setPassword('');
        setBannerError('Something went wrong. Please try again.');
        setIsLoading(false);
        return;
      }

      saveStaffSession(data.data);
      setCubeSuccessSpin(true);
      window.setTimeout(() => {
        navigate('/restaurant-staff', { replace: true });
      }, 800);
    } catch (error) {
      setPassword('');
      setBannerError(resolveLoginError(error));
      setIsLoading(false);
    }
  };

  if (brandingLoading) {
    return <LoginSkeleton />;
  }

  if (brandingError || !branding) {
    return (
      <div className="cube-page font-body relative flex h-screen w-screen items-center justify-center overflow-hidden px-6">
        <CubePageStyles />
        <div className="cube-page-glow pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="relative z-10 w-full max-w-md rounded-2xl border p-10 text-center"
          style={{
            background: 'rgba(255,255,255,0.04)',
            borderColor: 'rgba(232,68,26,0.25)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <AlertTriangle className="mx-auto h-12 w-12" style={{ color: PRIMARY }} aria-hidden />
          <h1 className="mt-4 text-2xl font-bold text-white">Branch not found</h1>
          <p className="mt-2 text-sm text-white/45">{brandingError}</p>
          <Link
            to="/"
            className="staff-signin-btn mt-6 inline-flex items-center justify-center rounded-[10px] px-6 py-3 text-sm font-semibold text-white transition-all duration-200 ease-in-out"
            style={{ background: `linear-gradient(135deg, ${PRIMARY}, ${PRIMARY_DARK})` }}
          >
            Go to ReserveBites
          </Link>
        </div>
        <p className="absolute bottom-5 text-[11px] text-white/20">Powered by ReserveBites</p>
      </div>
    );
  }

  const branchBadge = `${branding.restaurant_name} — ${branding.branch_name}${branding.branch_city ? `, ${branding.branch_city}` : ''}`;

  return (
    <div className="cube-page font-body relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden">
      <CubePageStyles />
      <div className="cube-page-glow pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative z-10 flex flex-col items-center px-4">
        <BrandCube successSpin={cubeSuccessSpin} />

        <div
          className="w-[380px] max-w-[calc(100vw-32px)]"
          style={{
            marginTop: 28,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(232,68,26,0.25)',
            borderRadius: 16,
            padding: 32,
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          }}
        >
          {/* ReserveBites logo row */}
          <div className="flex items-center justify-center gap-2">
            <span
              className="flex items-center justify-center text-[11px] font-bold text-white"
              style={{ width: 18, height: 18, background: PRIMARY, borderRadius: 4 }}
            >
              R
            </span>
            <span className="text-base font-bold" style={{ color: PRIMARY }}>
              ReserveBites
            </span>
          </div>

          {/* Branch badge */}
          <div className="mt-3 flex justify-center">
            <span
              className="inline-block text-center"
              style={{
                background: 'rgba(232,68,26,0.15)',
                color: '#ff6b47',
                fontSize: 11,
                borderRadius: 20,
                padding: '4px 12px',
              }}
            >
              {branchBadge}
            </span>
          </div>

          <h1
            className="mt-4 text-center font-bold text-white"
            style={{ fontSize: 28, marginTop: 16 }}
          >
            Welcome back
          </h1>
          <p className="mt-1 text-center text-[13px] text-white/45">
            Sign in to your staff account
          </p>

          {bannerError ? (
            <div
              role="alert"
              aria-live="assertive"
              className="relative mt-5 flex items-start gap-2 rounded-[10px] border border-red-500/30 bg-red-500/10 p-3 pr-9"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden />
              <p className="flex-1 text-xs leading-relaxed text-red-300">{bannerError}</p>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="absolute right-2.5 top-2.5 text-red-400/60 transition-all duration-200 ease-in-out hover:text-red-300"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          <form
            aria-label="Staff login form"
            autoComplete="off"
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
          >
            {/* Username */}
            <div style={{ marginTop: bannerError ? 16 : 20 }}>
              <div className="relative">
                <span
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base opacity-60"
                  aria-hidden
                >
                  👤
                </span>
                <input
                  id="staff-login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Username"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (touched.username) {
                      runFieldValidation('username', event.target.value);
                    }
                  }}
                  onBlur={handleUsernameBlur}
                  className={cn(
                    'staff-login-input w-full text-white transition-all duration-200 ease-in-out',
                    shakeUsername && 'staff-input-shake',
                  )}
                  style={{
                    height: 46,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 10,
                    fontSize: 14,
                    padding: '0 14px 0 40px',
                  }}
                />
              </div>
              {touched.username && fieldErrors.username ? (
                <p role="alert" className="mt-1 text-[11px]" style={{ color: '#ff6b47' }}>
                  {fieldErrors.username}
                </p>
              ) : null}
            </div>

            {/* Password */}
            <div className="relative mt-3">
              <span
                className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-base opacity-60"
                aria-hidden
              >
                🔒
              </span>
              <input
                id="staff-login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (touched.password) {
                    runFieldValidation('password', event.target.value);
                  }
                }}
                onBlur={handlePasswordBlur}
                className={cn(
                  'staff-login-input w-full text-white transition-all duration-200 ease-in-out',
                  shakePassword && 'staff-input-shake',
                )}
                style={{
                  height: 46,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10,
                  fontSize: 14,
                  padding: '0 40px 0 40px',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-base transition-all duration-200 ease-in-out hover:opacity-80"
                style={{ color: 'rgba(255,255,255,0.4)' }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? '🙈' : '👁'}
              </button>
            </div>
            {touched.password && fieldErrors.password ? (
              <p role="alert" className="mt-1 text-[11px]" style={{ color: '#ff6b47' }}>
                {fieldErrors.password}
              </p>
            ) : null}

            {/* Sign In */}
            <button
              type="submit"
              disabled={isLoading || cubeSuccessSpin}
              aria-busy={isLoading}
              className={cn(
                'staff-signin-btn mt-5 flex w-full items-center justify-center gap-2 text-white transition-all duration-200 ease-in-out',
                (isLoading || cubeSuccessSpin) && 'cursor-not-allowed opacity-90',
              )}
              style={{
                marginTop: 20,
                height: 48,
                background: `linear-gradient(135deg, ${PRIMARY}, ${PRIMARY_DARK})`,
                borderRadius: 10,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: '0.3px',
                border: 'none',
              }}
            >
              {isLoading ? (
                <>
                  <span className="staff-btn-spinner" aria-hidden />
                  Authenticating...
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-white/30" style={{ marginTop: 16 }}>
            Forgot your password? Contact your restaurant manager.
          </p>
        </div>
      </div>

      <p className="absolute bottom-5 z-10 text-center text-[11px] text-white/20">
        Powered by ReserveBites
      </p>
    </div>
  );
};

export default StaffLogin;
