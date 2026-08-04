import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import PosAccessDenied from '@/components/auth/PosAccessDenied';
import SaasLiveOpsGuard from '@/components/auth/SaasLiveOpsGuard';
import PosPinGate from '@/components/pos/PosPinGate';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useStaffSessionKeepAlive } from '@/hooks/useStaffSessionKeepAlive';
import { getStoredPosDeviceSession, savePosDeviceSession } from '@/lib/deviceSession';
import {
  STAFF_KEYS,
  buildStaffLoginPath,
  clearStaffSession,
  getStaffBranchCode,
  getStaffBranchId,
  getStaffPermissions,
  getStaffPosSessionId,
  getStaffRefreshToken,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { posPinApi } from '@/services/posPinApi';
import { saasBillingApi } from '@/services/saasBillingApi';

/** Fallback if status API omits idle_relock_seconds (15 minutes). */
const DEFAULT_IDLE_RELOCK_MS = 15 * 60 * 1000;
/** Bound "Preparing POS session…" so a missing session never spins forever. */
export const POS_PREPARE_TIMEOUT_MS = 12_000;
const POS_ACQUIRE_MAX_ATTEMPTS = 3;

type PosAccessGuardProps = {
  children: React.ReactNode;
};

function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((err: unknown) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function staffLoginPath(sessionExpired = false): string {
  const base = buildStaffLoginPath(getStaffRestaurantSlug(), getStaffBranchCode());
  if (!sessionExpired) return base;
  const join = base.includes('?') ? '&' : '?';
  return `${base}${join}session=expired`;
}

const PosPrepareError = ({
  message,
  onRetry,
  loginPath,
}: {
  message: string;
  onRetry: () => void;
  loginPath: string;
}) => {
  const atCapacity = /at capacity/i.test(message);
  return (
  <div
    className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6"
    data-testid="pos-prepare-error"
  >
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-sm text-white/90">
      <p className="text-base font-semibold text-white">Could not start POS</p>
      <p className="mt-2 text-white/70">{message}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={onRetry}
          className="h-10 rounded-lg bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-400"
        >
          Retry
        </button>
        <Link
          to={loginPath}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-white/20 px-4 text-sm font-medium text-white/80 hover:bg-white/5"
        >
          Back to login
        </Link>
      </div>
      {atCapacity ? (
        <p className="mt-4 text-xs text-white/50">
          Owners can free a stuck terminal under{' '}
          <Link to="/restaurant-panel/billing/devices" className="underline hover:text-white/80">
            Billing → Active devices
          </Link>
          .
        </p>
      ) : null}
    </div>
  </div>
  );
};

const PosAccessGuard = ({ children }: PosAccessGuardProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { branchId } = useBranchContext();
  const staffAuthed = isStaffAuthenticated();
  const [ownerReady, setOwnerReady] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [staffSessionId, setStaffSessionId] = useState<string | null>(null);
  const [staffBranchId, setStaffBranchId] = useState<number | null>(null);
  const [staffPrepareError, setStaffPrepareError] = useState<string | null>(null);
  const [staffPrepareBusy, setStaffPrepareBusy] = useState(false);
  const [staffRedirectToLogin, setStaffRedirectToLogin] = useState(false);
  const [prepareNonce, setPrepareNonce] = useState(0);
  const [idleRelockMs, setIdleRelockMs] = useState(DEFAULT_IDLE_RELOCK_MS);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useStaffSessionKeepAlive(staffAuthed);

  const acquireMutation = useMutation({
    mutationFn: async () => {
      if (!branchId) throw new Error('Select a branch before opening POS.');
      const existing = getStoredPosDeviceSession();
      const result = await withTimeout(
        saasBillingApi.acquirePosSession({
          branch_id: branchId,
          session_id: existing?.branchId === branchId ? existing.sessionId : undefined,
        }),
        POS_PREPARE_TIMEOUT_MS,
        'POS session setup timed out. Check your connection and try again.',
      );
      savePosDeviceSession({ sessionId: result.session_id, branchId: result.branch_id });
      return result;
    },
  });

  useEffect(() => {
    if (staffAuthed || isLoading) return;
    if (!(isAuthenticated && user?.role === 'restaurant_owner')) return;
    if (!branchId) {
      setOwnerError('Select a branch in the owner panel before opening POS.');
      return;
    }
    setOwnerReady(false);
    setOwnerError(null);
    acquireMutation
      .mutateAsync()
      .then(() => setOwnerReady(true))
      .catch((error: Error) => setOwnerError(error.message || 'Could not reserve a POS terminal.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mutateAsync identity changes every render
  }, [staffAuthed, isLoading, isAuthenticated, user?.role, branchId]);

  const persistStaffPosSession = useCallback((sessionId: string, nextBranchId: number) => {
    try {
      localStorage.setItem(STAFF_KEYS.posSessionId, sessionId);
    } catch {
      // ignore storage failures — in-memory session still unlocks this tab
    }
    savePosDeviceSession({ sessionId, branchId: nextBranchId });
    setStaffSessionId(sessionId);
    setStaffBranchId(nextBranchId);
    setStaffPrepareError(null);
    setStaffPrepareBusy(false);
  }, []);

  const expireStaffToLogin = useCallback((message?: string) => {
    const branchIdForRelease = getStaffBranchId() || getStoredPosDeviceSession()?.branchId || null;
    const sessionIdForRelease =
      getStaffPosSessionId() || getStoredPosDeviceSession()?.sessionId || null;
    if (branchIdForRelease && sessionIdForRelease) {
      void saasBillingApi
        .releasePosSession({
          branch_id: branchIdForRelease,
          session_id: sessionIdForRelease,
        })
        .catch(() => undefined);
    }
    clearStaffSession();
    setStaffSessionId(null);
    setStaffBranchId(null);
    setStaffPrepareBusy(false);
    setStaffPrepareError(message || 'Session expired — please log in again.');
    setStaffRedirectToLogin(true);
  }, []);

  useEffect(() => {
    if (!staffAuthed) {
      setStaffPrepareBusy(false);
      setStaffPrepareError(null);
      setStaffRedirectToLogin(false);
      return;
    }
    if (!getStaffPermissions().pos) return;

    let cancelled = false;
    const stored = getStoredPosDeviceSession();
    const existingSid = stored?.sessionId || getStaffPosSessionId() || null;
    const existingBid = stored?.branchId || getStaffBranchId() || branchId || null;

    if (existingSid && existingBid) {
      setStaffSessionId(existingSid);
      setStaffBranchId(existingBid);
      setStaffPrepareError(null);
      setStaffPrepareBusy(false);
      setPinUnlocked(false);
      return;
    }

    setPinUnlocked(false);
    setStaffSessionId(null);
    setStaffBranchId(existingBid);
    setStaffPrepareBusy(true);
    setStaffPrepareError(null);

    const failSoft = (message: string) => {
      if (cancelled) return;
      setStaffPrepareBusy(false);
      setStaffPrepareError(message);
    };

    const run = async () => {
      const bid = existingBid || getStaffBranchId() || branchId;
      if (!bid) {
        expireStaffToLogin(
          'Your staff session is incomplete (missing branch). Please log in again.',
        );
        return;
      }

      try {
        const result = await withTimeout(
          (async () => {
            let lastError: unknown = null;
            for (let attempt = 1; attempt <= POS_ACQUIRE_MAX_ATTEMPTS; attempt += 1) {
              if (cancelled) throw new Error('cancelled');
              try {
                return await saasBillingApi.acquirePosSession({
                  branch_id: bid,
                  session_id:
                    getStoredPosDeviceSession()?.sessionId || getStaffPosSessionId() || undefined,
                  refresh: getStaffRefreshToken() ?? undefined,
                });
              } catch (err) {
                lastError = err;
                if (isUnauthorized(err)) throw err;
                if (attempt < POS_ACQUIRE_MAX_ATTEMPTS) {
                  await sleep(400 * attempt);
                }
              }
            }
            if (lastError instanceof Error) throw lastError;
            throw new Error('Could not reserve a POS terminal. Try again or sign in again.');
          })(),
          POS_PREPARE_TIMEOUT_MS,
          'POS session setup timed out. Check your connection and try again.',
        );
        if (cancelled) return;
        persistStaffPosSession(result.session_id, result.branch_id);
      } catch (err) {
        if (cancelled || (err instanceof Error && err.message === 'cancelled')) return;
        if (isUnauthorized(err)) {
          expireStaffToLogin('Session expired — please log in again.');
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not reserve a POS terminal. Try again or sign in again.';
        failSoft(message);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [staffAuthed, branchId, prepareNonce, persistStaffPosSession, expireStaffToLogin]);

  useEffect(() => {
    if (!staffAuthed || !staffSessionId || !staffBranchId) return;

    const bump = () => {
      void saasBillingApi
        .acquirePosSession({
          branch_id: staffBranchId,
          session_id: staffSessionId,
          refresh: getStaffRefreshToken() ?? undefined,
        })
        .catch(() => undefined);
    };

    bump();
    const interval = window.setInterval(bump, 10 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [staffAuthed, staffSessionId, staffBranchId]);

  const relock = useCallback(async () => {
    setPinUnlocked(false);
    if (staffSessionId) {
      try {
        await posPinApi.lock({ session_id: staffSessionId });
      } catch {
        // Local lock still applies even if the clear call fails.
      }
    }
  }, [staffSessionId]);

  const handleUnlocked = useCallback((idleSeconds?: number) => {
    setPinUnlocked(true);
    if (idleSeconds && idleSeconds > 0) {
      setIdleRelockMs(idleSeconds * 1000);
    }
  }, []);

  useEffect(() => {
    if (!staffAuthed || !pinUnlocked) return;

    const bump = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        void relock();
      }, idleRelockMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'mousemove',
      'scroll',
    ];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    bump();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, bump));
    };
  }, [staffAuthed, pinUnlocked, idleRelockMs, relock]);

  if (staffRedirectToLogin) {
    return <Navigate to={staffLoginPath(true)} replace />;
  }

  if (staffAuthed) {
    if (!getStaffPermissions().pos) {
      return <PosAccessDenied />;
    }

    if (staffPrepareError) {
      return (
        <PosPrepareError
          message={staffPrepareError}
          loginPath={staffLoginPath(staffPrepareError.toLowerCase().includes('session expired'))}
          onRetry={() => {
            setStaffPrepareError(null);
            setPrepareNonce((n) => n + 1);
          }}
        />
      );
    }

    if (!pinUnlocked) {
      if (staffPrepareBusy || !staffSessionId || !staffBranchId) {
        return (
          <div
            className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0f1115] text-sm text-white/70"
            data-testid="pos-preparing"
          >
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            <p>Preparing POS session…</p>
          </div>
        );
      }
      return (
        <PosPinGate
          branchId={staffBranchId}
          sessionId={staffSessionId}
          mode="unlock"
          onSessionInvalid={() => expireStaffToLogin('Session expired — please log in again.')}
          onUnlocked={() => {
            void posPinApi
              .status({ branch_id: staffBranchId, session_id: staffSessionId })
              .then((s) => handleUnlocked(s.idle_relock_seconds))
              .catch((err) => {
                if (isUnauthorized(err)) {
                  expireStaffToLogin('Session expired — please log in again.');
                  return;
                }
                handleUnlocked();
              });
          }}
        />
      );
    }
    return <SaasLiveOpsGuard>{children}</SaasLiveOpsGuard>;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (isAuthenticated && user?.role === 'restaurant_owner') {
    if (ownerError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-6">
          <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-900">
            <p className="font-semibold">POS unavailable</p>
            <p className="mt-2">{ownerError}</p>
            <button
              type="button"
              className="mt-4 h-10 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
              onClick={() => {
                setOwnerError(null);
                setOwnerReady(false);
                acquireMutation
                  .mutateAsync()
                  .then(() => setOwnerReady(true))
                  .catch((error: Error) =>
                    setOwnerError(error.message || 'Could not reserve a POS terminal.'),
                  );
              }}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    if (!ownerReady || acquireMutation.isPending) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      );
    }
    return <SaasLiveOpsGuard>{children}</SaasLiveOpsGuard>;
  }

  return <Navigate to={staffLoginPath()} replace />;
};

export default PosAccessGuard;
