import { useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';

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
    <div className={cn('min-h-screen flex items-center justify-center p-6', isDark ? 'bg-slate-950' : 'bg-gray-50')}>
      <div
        className={cn(
          'w-full max-w-md rounded-2xl border p-8 shadow-sm',
          isDark ? 'border-slate-800 bg-slate-900' : 'border-gray-200 bg-white',
        )}
      >
        <div className="mb-8 text-center">
          <h1 className={cn('text-2xl font-bold', isDark ? 'text-white' : 'text-[#FF4500]')}>ReserveBites</h1>
          <p className={cn('mt-1 text-sm font-medium', isDark ? 'text-slate-400' : 'text-[#FF4500]')}>{subtitle}</p>
          <h2 className={cn('mt-4 text-lg font-semibold', isDark ? 'text-white' : 'text-gray-900')}>{title}</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={cn('mb-1 block text-sm font-medium', isDark ? 'text-slate-300' : 'text-gray-700')}>
              {usernameLabel}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={usernamePlaceholder}
                required
                className={cn('h-11 pl-9', isDark && 'border-slate-700 bg-slate-800 text-white')}
              />
            </div>
          </div>

          <div>
            <label className={cn('mb-1 block text-sm font-medium', isDark ? 'text-slate-300' : 'text-gray-700')}>
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className={cn('h-11 pl-9 pr-10', isDark && 'border-slate-700 bg-slate-800 text-white')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full bg-[#FF4500] font-semibold text-white hover:bg-[#e63e00]"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        {footerNote ? (
          <p className="mt-4 text-center text-xs text-gray-500">{footerNote}</p>
        ) : null}

        {registerPath ? (
          <p className="mt-4 text-center text-sm text-gray-600">
            New delivery partner?{' '}
            <Link to={registerPath} className="font-medium text-[#FF4500] hover:underline">
              {registerLabel}
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default PortalLoginCard;
