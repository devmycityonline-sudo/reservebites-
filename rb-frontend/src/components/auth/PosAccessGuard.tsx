import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import PosAccessDenied from '@/components/auth/PosAccessDenied';
import SaasLiveOpsGuard from '@/components/auth/SaasLiveOpsGuard';
import PosPinGate from '@/components/pos/PosPinGate';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useStaffSessionKeepAlive } from '@/hooks/useStaffSessionKeepAlive';
import { getStoredPosDeviceSession, savePosDeviceSession } from '@/lib/deviceSession';
import {
  buildStaffLoginPath,
  getStaffBranchCode,
  getStaffBranchId,
  getStaffPermissions,
  getStaffPosSessionId,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { posPinApi } from '@/services/posPinApi';
import { saasBillingApi } from '@/services/saasBillingApi';

/** Fallback if status API omits idle_relock_seconds (15 minutes). */
const DEFAULT_IDLE_RELOCK_MS = 15 * 60 * 1000;

type PosAccessGuardProps = {
  children: React.ReactNode;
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
  const [idleRelockMs, setIdleRelockMs] = useState(DEFAULT_IDLE_RELOCK_MS);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useStaffSessionKeepAlive(staffAuthed);

  const acquireMutation = useMutation({
    mutationFn: async () => {
      if (!branchId) throw new Error('Select a branch before opening POS.');
      const existing = getStoredPosDeviceSession();
      const result = await saasBillingApi.acquirePosSession({
        branch_id: branchId,
        session_id: existing?.branchId === branchId ? existing.sessionId : undefined,
      });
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
  }, [staffAuthed, isLoading, isAuthenticated, user?.role, branchId]);

  useEffect(() => {
    if (!staffAuthed) return;
    const stored = getStoredPosDeviceSession();
    const sid = stored?.sessionId || getStaffPosSessionId() || null;
    const bid = stored?.branchId || getStaffBranchId() || branchId || null;
    setStaffSessionId(sid);
    setStaffBranchId(bid);
    setPinUnlocked(false);
  }, [staffAuthed, branchId]);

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

  if (staffAuthed) {
    if (!getStaffPermissions().pos) {
      return <PosAccessDenied />;
    }
    if (!pinUnlocked) {
      if (!staffSessionId || !staffBranchId) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-[#0f1115] text-sm text-white/70">
            Preparing POS session…
          </div>
        );
      }
      return (
        <PosPinGate
          branchId={staffBranchId}
          sessionId={staffSessionId}
          mode="unlock"
          onUnlocked={() => {
            void posPinApi
              .status({ branch_id: staffBranchId, session_id: staffSessionId })
              .then((s) => handleUnlocked(s.idle_relock_seconds))
              .catch(() => handleUnlocked());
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

  return (
    <Navigate
      to={buildStaffLoginPath(getStaffRestaurantSlug(), getStaffBranchCode())}
      replace
    />
  );
};

export default PosAccessGuard;
