import { useEffect, useState } from 'react';
import axios from 'axios';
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
  /** Called when PIN status/verify returns 401 — parent should clear session / send to login. */
  onSessionInvalid?: () => void;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
export const POS_PIN_STATUS_TIMEOUT_MS = 12_000;
/** Staff POS PIN is fixed at exactly 4 digits. */
export const POS_PIN_LENGTH = 4;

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
  onSessionInvalid,
}: PosPinGateProps) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hasPin, setHasPin] = useState(true);
  const [statusLoading, setStatusLoading] = useState(mode === 'unlock');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNonce, setStatusNonce] = useState(0);

  useEffect(() => {
    if (mode !== 'unlock') {
      setStatusLoading(false);
      return;
    }

    let cancelled = false;
    setStatusLoading(true);
    setStatusError(null);

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setStatusLoading(false);
      setStatusError('POS PIN check timed out. Check your connection and try again.');
    }, POS_PIN_STATUS_TIMEOUT_MS);

    posPinApi
      .status({ branch_id: branchId, session_id: sessionId })
      .then((status) => {
        if (cancelled) return;
        window.clearTimeout(timer);
        setStatusLoading(false);
        if (status.owner_bypass || status.unlocked) {
          onUnlocked();
          return;
        }
        setHasPin(status.has_pin);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        window.clearTimeout(timer);
        setStatusLoading(false);
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          onSessionInvalid?.();
          return;
        }
        setHasPin(true);
        setStatusError(
          err instanceof Error ? err.message : 'Could not verify POS PIN status. Try again.',
        );
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // intentionally omit callbacks to avoid re-fetch loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, sessionId, mode, statusNonce]);

  const submit = async (value: string) => {
    if (submitting || value.length !== POS_PIN_LENGTH) return;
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
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        onSessionInvalid?.();
        return;
      }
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
      if (prev.length >= POS_PIN_LENGTH) return prev;
      const next = `${prev}${key}`;
      if (next.length === POS_PIN_LENGTH) {
        // Auto-submit on 4th digit (standard short PIN pad UX).
        window.setTimeout(() => void submit(next), 0);
      }
      return next;
    });
  };

  const lockedLabel = lockedUntil
    ? `Locked until ${new Date(lockedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : null;

  if (statusLoading) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0f1115] text-sm text-white/70"
        data-testid="pos-pin-status-loading"
      >
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        <p>Checking POS PIN…</p>
      </div>
    );
  }

  if (statusError) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6"
        data-testid="pos-pin-status-error"
      >
        <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1a1d24] p-6 text-center text-sm text-white/90">
          <p className="font-semibold text-white">Could not open POS PIN gate</p>
          <p className="mt-2 text-white/60">{statusError}</p>
          <button
            type="button"
            className="mt-5 h-10 rounded-lg bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-400"
            onClick={() => setStatusNonce((n) => n + 1)}
          >
            Retry
          </button>
          {onCancel ? (
            <button
              type="button"
              className="mt-2 w-full text-sm text-white/50 hover:text-white/80"
              onClick={onCancel}
            >
              Cancel
            </button>
          ) : null}
        </div>
      </div>
    );
  }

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
                ? 'Re-enter your 4-digit PIN to leave this POS session.'
                : 'Enter your 4-digit PIN to unlock the register.')}
          </p>
        </div>

        {!hasPin ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center text-sm text-amber-100">
            No POS PIN assigned yet. Ask your owner or manager to set a 4-digit PIN for this branch.
          </p>
        ) : (
          <>
            <div className="mb-4 flex justify-center gap-2" data-testid="pos-pin-dots" aria-live="polite">
              {Array.from({ length: POS_PIN_LENGTH }).map((_, i) => (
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
              disabled={submitting || Boolean(lockedUntil) || pin.length !== POS_PIN_LENGTH}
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
