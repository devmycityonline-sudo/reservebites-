import { useEffect, useState } from 'react';
import { Delete, Loader2, Lock } from 'lucide-react';

import { posPinApi, type PosPinErrorData } from '@/services/posPinApi';

type PosPinGateProps = {
  branchId: number;
  sessionId: string;
  mode?: 'unlock' | 'logout';
  title?: string;
  subtitle?: string;
  onUnlocked: () => void;
  onCancel?: () => void;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/**
 * Numeric PIN keypad for POS unlock / logout confirm.
 * Calls the shared /api/pos/pin/* endpoints (same as any future mobile client).
 */
const PosPinGate = ({
  branchId,
  sessionId,
  mode = 'unlock',
  title,
  subtitle,
  onUnlocked,
  onCancel,
}: PosPinGateProps) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hasPin, setHasPin] = useState(true);
  const [minLength, setMinLength] = useState(4);
  const [maxLength, setMaxLength] = useState(6);

  useEffect(() => {
    let cancelled = false;
    posPinApi
      .status({ branch_id: branchId, session_id: sessionId })
      .then((status) => {
        if (cancelled) return;
        if (status.owner_bypass || (mode === 'unlock' && status.unlocked)) {
          onUnlocked();
          return;
        }
        setHasPin(status.has_pin);
        setMinLength(status.min_length || 4);
        setMaxLength(status.max_length || 6);
      })
      .catch(() => {
        if (!cancelled) setHasPin(true);
      });
    return () => {
      cancelled = true;
    };
    // intentionally omit onUnlocked to avoid re-fetch loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, sessionId, mode]);

  const submit = async (value: string) => {
    if (submitting || value.length < minLength) return;
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'logout') {
        await posPinApi.confirmLogout({ branch_id: branchId, session_id: sessionId, pin: value });
      } else {
        await posPinApi.verify({ branch_id: branchId, session_id: sessionId, pin: value });
      }
      onUnlocked();
    } catch (err: unknown) {
      const e = err as Error & { data?: PosPinErrorData };
      setPin('');
      setError(e.message || 'Incorrect PIN');
      setRemaining(e.data?.remaining_attempts ?? null);
      setLockedUntil(e.data?.locked_until ?? null);
      if (e.data?.code === 'pin_not_set') setHasPin(false);
    } finally {
      setSubmitting(false);
    }
  };

  const press = (key: (typeof KEYS)[number]) => {
    if (submitting || lockedUntil) return;
    if (key === '') return;
    if (key === 'del') {
      setPin((p) => p.slice(0, -1));
      return;
    }
    setPin((prev) => {
      if (prev.length >= maxLength) return prev;
      return `${prev}${key}`;
    });
  };

  const lockedLabel = lockedUntil
    ? `Locked until ${new Date(lockedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0f1115] px-4">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#1a1d24] p-6 text-white shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/20 text-orange-400">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold">
            {title || (mode === 'logout' ? 'Confirm logout' : 'Enter POS PIN')}
          </h1>
          <p className="mt-1 text-sm text-white/60">
            {subtitle ||
              (mode === 'logout'
                ? 'Re-enter your PIN to leave this POS session.'
                : 'Required after login before using the register.')}
          </p>
        </div>

        {!hasPin ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center text-sm text-amber-100">
            No POS PIN assigned yet. Ask your owner or manager to set one for this branch.
          </p>
        ) : (
          <>
            <div className="mb-4 flex justify-center gap-2">
              {Array.from({ length: Math.max(4, pin.length || 4) }).map((_, i) => (
                <span
                  key={i}
                  className={[
                    'h-3 w-3 rounded-full border border-white/30',
                    i < pin.length ? 'bg-orange-400 border-orange-400' : 'bg-transparent',
                  ].join(' ')}
                />
              ))}
            </div>

            {error ? (
              <p className="mb-3 text-center text-sm text-red-300">
                {error}
                {remaining != null ? ` · ${remaining} attempt${remaining === 1 ? '' : 's'} left` : ''}
              </p>
            ) : null}
            {lockedLabel ? <p className="mb-3 text-center text-sm text-amber-200">{lockedLabel}</p> : null}

            <div className="grid grid-cols-3 gap-2">
              {KEYS.map((key, index) => (
                <button
                  key={`${key}-${index}`}
                  type="button"
                  disabled={submitting || Boolean(lockedUntil) || key === ''}
                  onClick={() => press(key)}
                  className={[
                    'flex h-14 items-center justify-center rounded-2xl text-xl font-semibold transition',
                    key === ''
                      ? 'invisible'
                      : 'bg-white/5 hover:bg-white/10 active:bg-orange-500/30 disabled:opacity-40',
                  ].join(' ')}
                >
                  {key === 'del' ? <Delete className="h-5 w-5" /> : key}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={submitting || Boolean(lockedUntil) || pin.length < minLength}
              onClick={() => void submit(pin)}
              className="mt-4 w-full rounded-2xl bg-orange-500 py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              {mode === 'logout' ? 'Confirm logout' : 'Unlock POS'}
            </button>
          </>
        )}

        {submitting ? (
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-white/50">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking…
          </div>
        ) : null}

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="mt-5 w-full text-center text-sm text-white/50 hover:text-white/80"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default PosPinGate;
