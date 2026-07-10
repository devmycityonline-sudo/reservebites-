import { useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, Loader2, LockKeyhole, UtensilsCrossed } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  grantSiteAccess,
  isAlphanumericPassword,
  isSiteAccessGranted,
  isSiteGateEnabled,
} from '@/lib/siteAccess';
import { cn } from '@/lib/utils';

type SiteAccessGateProps = {
  children: ReactNode;
};

const SiteAccessScreen = ({ onUnlock }: { onUnlock: () => void }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!isAlphanumericPassword(password)) {
      setError('Use letters and numbers only (no spaces or symbols).');
      setShake(true);
      return;
    }

    setLoading(true);
    window.setTimeout(() => {
      const ok = grantSiteAccess(password);
      setLoading(false);
      if (ok) {
        onUnlock();
        return;
      }
      setError('Incorrect access password. Please try again.');
      setShake(true);
      setPassword('');
    }, 350);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0f0a08] px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-96 w-96 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(249,115,22,0.12),transparent_55%)]" />
      </div>

      <div
        className={cn(
          'relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 shadow-2xl shadow-black/40 backdrop-blur-xl',
          shake && 'animate-[shake_0.45s_ease-in-out]',
        )}
        onAnimationEnd={() => setShake(false)}
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-orange-500 text-white shadow-lg shadow-orange-500/30">
            <UtensilsCrossed className="h-7 w-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-300/90">
            Private preview
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold text-white">ReserveBites</h1>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/60">
            This site is password protected. Enter the access code shared with your team to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="site-access-password" className="text-sm font-medium text-white/80">
              Access password
            </label>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
              <Input
                id="site-access-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                autoComplete="off"
                autoFocus
                placeholder="Enter alphanumeric password"
                className="h-12 border-white/10 bg-white/5 pl-10 pr-11 text-white placeholder:text-white/30 focus-visible:border-orange-400/60 focus-visible:ring-orange-400/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 transition hover:text-white/70"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-white/40">Letters and numbers only</p>
          </div>

          {error ? (
            <p className="rounded-xl border border-red-400/20 bg-red-500/10 px-3 py-2 text-center text-sm text-red-200">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={loading || password.length === 0}
            className="h-12 w-full rounded-xl bg-gradient-to-r from-primary to-orange-500 text-base font-semibold text-white shadow-lg shadow-orange-500/25 hover:from-primary/90 hover:to-orange-500/90"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Verifying...
              </>
            ) : (
              'Enter site'
            )}
          </Button>
        </form>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-6px); }
          80% { transform: translateX(6px); }
        }
      `}</style>
    </div>
  );
};

const SiteAccessGate = ({ children }: SiteAccessGateProps) => {
  const [unlocked, setUnlocked] = useState(() => isSiteAccessGranted());

  if (!isSiteGateEnabled() || unlocked) {
    return <>{children}</>;
  }

  return <SiteAccessScreen onUnlock={() => setUnlocked(true)} />;
};

export default SiteAccessGate;
