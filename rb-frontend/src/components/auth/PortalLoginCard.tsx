import { useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';

import AuthSplitLayout from '@/components/auth/AuthSplitLayout';
import { deliveryLoginSlides } from '@/components/auth/authShowcaseSlides';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/axios';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { LoginResponse } from '@/types/auth';

type PortalLoginCardProps = {
  title: string;
  subtitle: string;
  endpoint: string;
  forbiddenMessage: string;
  variant?: 'default' | 'dark';
  usernameLabel?: string;
  usernamePlaceholder?: string;
  registerPath?: string;
  registerLabel?: string;
  footerNote?: string;
};

const PortalLoginCard = ({
  title,
  subtitle,
  endpoint,
  forbiddenMessage,
  variant = 'default',
  usernameLabel = 'Username',
  usernamePlaceholder = 'your_username',
  registerPath,
  registerLabel = 'Register here',
  footerNote,
}: PortalLoginCardProps) => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isDark = variant === 'dark';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data } = await api.post<LoginResponse>(endpoint, { username, password });
      login(data.access, data.refresh, data.user);
      navigate(data.user.redirect_to);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 403) {
          setError(forbiddenMessage);
          return;
        }
        if (status === 401) {
          const detail = typeof err.response?.data === 'object' && err.response.data
            ? String((err.response.data as { detail?: string }).detail ?? '')
            : '';
          if (detail.toLowerCase().includes('disabled')) {
            setError('Your account is not active yet. Complete registration and wait for admin approval.');
            return;
          }
          setError('Invalid username or password');
          return;
        }
      }
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      slides={deliveryLoginSlides}
      brandHref="/delivery-agent"
      accent={isDark ? 'slate' : 'rose'}
      className={isDark ? 'bg-slate-950' : undefined}
    >
      <div
        className={cn(
          'rounded-2xl border p-7 shadow-xl sm:p-8',
          isDark ? 'border-slate-800 bg-slate-900' : 'border-white/80 bg-white/95 backdrop-blur',
        )}
      >
        <div className="mb-7">
          <p className={cn('text-sm font-semibold', isDark ? 'text-orange-300' : 'text-[#E23744]')}>
            {subtitle}
          </p>
          <h1 className={cn('mt-1 text-2xl font-bold tracking-tight', isDark ? 'text-white' : 'text-slate-900')}>
            {title}
          </h1>
          <p className={cn('mt-2 text-sm', isDark ? 'text-slate-400' : 'text-slate-500')}>
            Sign in to continue to your partner workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={cn('mb-1.5 block text-sm font-medium', isDark ? 'text-slate-300' : 'text-slate-700')}>
              {usernameLabel}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={usernamePlaceholder}
                required
                className={cn('h-11 rounded-xl pl-9', isDark && 'border-slate-700 bg-slate-800 text-white')}
              />
            </div>
          </div>

          <div>
            <label className={cn('mb-1.5 block text-sm font-medium', isDark ? 'text-slate-300' : 'text-slate-700')}>
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className={cn('h-11 rounded-xl pl-9 pr-10', isDark && 'border-slate-700 bg-slate-800 text-white')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error ? <p className="text-sm text-red-500">{error}</p> : null}

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-xl bg-[#E23744] font-semibold text-white hover:bg-[#cb2f3b]"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        {footerNote ? (
          <p className={cn('mt-4 text-center text-xs', isDark ? 'text-slate-500' : 'text-slate-500')}>{footerNote}</p>
        ) : null}

        {registerPath ? (
          <p className={cn('mt-4 text-center text-sm', isDark ? 'text-slate-400' : 'text-slate-600')}>
            New delivery partner?{' '}
            <Link to={registerPath} className="font-semibold text-[#E23744] hover:underline">
              {registerLabel}
            </Link>
          </p>
        ) : null}
      </div>
    </AuthSplitLayout>
  );
};

export default PortalLoginCard;
