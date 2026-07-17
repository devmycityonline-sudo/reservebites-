import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import PosAccessDenied from '@/components/auth/PosAccessDenied';
import SaasLiveOpsGuard from '@/components/auth/SaasLiveOpsGuard';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useStaffSessionKeepAlive } from '@/hooks/useStaffSessionKeepAlive';
import { getStoredPosDeviceSession, savePosDeviceSession } from '@/lib/deviceSession';
import {
  buildStaffLoginPath,
  getStaffBranchCode,
  getStaffPermissions,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { saasBillingApi } from '@/services/saasBillingApi';

type PosAccessGuardProps = {
  children: React.ReactNode;
};

const PosAccessGuard = ({ children }: PosAccessGuardProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { branchId } = useBranchContext();
  const staffAuthed = isStaffAuthenticated();
  const [ownerReady, setOwnerReady] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);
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

  if (staffAuthed) {
    if (!getStaffPermissions().pos) {
      return <PosAccessDenied />;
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
