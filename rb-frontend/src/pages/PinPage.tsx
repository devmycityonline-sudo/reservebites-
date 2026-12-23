import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, LockKeyhole, UtensilsCrossed } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type SiteAccessStatus = {
  enabled: boolean;
  granted: boolean;
};

function getSafeReturnPath(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/';
  }

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname === '/pin') {
      return '/';
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}

function getCsrfToken(): string {
  const cookie = document.cookie
    .split('; ')
    .find((part) => part.startsWith('csrftoken='));
  if (!cookie) return '';

  try {
    return decodeURIComponent(cookie.slice('csrftoken='.length));
  } catch {
    return '';
  }
}

const PinPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnPath = getSafeReturnPath(searchParams.get('next'));
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    fetch('/api/site-access/status/', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Unable to check site access.');
        }
        return response.json() as Promise<SiteAccessStatus>;
      })
      .then((status) => {
        if (!active) return;
        if (
          (status.enabled === false && status.granted === true) ||
          (status.enabled === true && status.granted === true)
        ) {
          navigate(returnPath, { replace: true });
          return;
        }
        if (status.enabled === true && status.granted === false) {
          setChecking(false);
          return;
        }
        throw new Error('Invalid site access response.');
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to connect. Please try again in a moment.');
        setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [navigate, returnPath]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/site-access/verify/', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCsrfToken(),
        },
        body: JSON.stringify({ pin, next: returnPath }),
      });
      const result = await response.json() as { success?: boolean; error?: string; redirect?: string };

      if (!response.ok || !result.success) {
        setError(result.error || 'Unable to verify your PIN. Please try again.');
        setPin('');
        return;
      }

      navigate(getSafeReturnPath(result.redirect ?? returnPath), { replace: true });
    } catch {
      setError('Unable to connect. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0f0a08] px-4 py-10">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-96 w-96 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(249,115,22,0.12),transparent_55%)]" />
      </div>

      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
        <header className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-orange-500 text-white shadow-lg shadow-orange-500/30">
            <UtensilsCrossed className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-300/90">
            ReserveBites
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold text-white">
            Site under construction
          </h1>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/65">
            We're getting things ready. Enter your PIN to continue to the site.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="site-pin" className="text-sm font-medium text-white/85">
              Site PIN
            </label>
            <div className="relative">
              <LockKeyhole
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40"
                aria-hidden="true"
              />
              <Input
                id="site-pin"
                name="site-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="text"
                autoComplete="off"
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value);
                  if (error) setError('');
                }}
                disabled={checking || loading}
                aria-describedby={error ? 'site-pin-error' : undefined}
                placeholder="Enter your PIN"
                className="h-12 border-white/10 bg-white/5 pl-10 pr-11 text-white placeholder:text-white/35 focus-visible:border-orange-400/60 focus-visible:ring-orange-400/20"
              />
              <button
                type="button"
                onClick={() => setShowPin((visible) => !visible)}
                disabled={checking || loading}
                aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showPin}
                className="absolute right-1.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-orange-300/25 bg-black/35 text-orange-200 shadow-sm transition hover:bg-orange-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 disabled:pointer-events-none disabled:opacity-50"
              >
                {showPin ? (
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error ? (
            <p
              id="site-pin-error"
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-500/10 px-3 py-2 text-center text-sm text-red-200"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={checking || loading || pin.length === 0}
            className="h-12 w-full rounded-xl bg-gradient-to-r from-primary to-orange-500 text-base font-semibold text-white shadow-lg shadow-orange-500/25 hover:from-primary/90 hover:to-orange-500/90"
          >
            {checking || loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {checking ? 'Checking...' : 'Verifying...'}
              </>
            ) : (
              'Enter site'
            )}
          </Button>
        </form>
      </section>
    </main>
  );
};

export default PinPage;
