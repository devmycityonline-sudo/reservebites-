import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';

import SaasLiveOpsDenied from '@/components/auth/SaasLiveOpsDenied';
import { Button } from '@/components/ui/button';
import { useStaffSaasAccess } from '@/hooks/useStaffSaasAccess';
import { useBranchContext } from '@/hooks/useBranchContext';
import { liveOpsAllowed } from '@/lib/saasBillingUtils';
import {
  buildStaffLoginPath,
  getStaffBranchCode,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { saasBillingApi } from '@/services/saasBillingApi';

type SaasLiveOpsGuardProps = {
  children: ReactNode;
};

function GuardLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <p className="text-sm text-gray-500">Loading...</p>
    </div>
  );
}

/**
 * Gates Live Orders / POS / KDS behind an active SaaS subscription.
 * Never pass through when restaurantId is missing — staff are sent to login;
 * owners see a select-restaurant prompt. SaaS / subscription fetches show
 * loading so protected content does not flash before access resolves.
 */
const SaasLiveOpsGuard = ({ children }: SaasLiveOpsGuardProps) => {
  const { restaurantId } = useBranchContext();
  const staffAuthed = isStaffAuthenticated();
  const staffSaas = useStaffSaasAccess();

  const ownerQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: Boolean(restaurantId) && !staffAuthed,
    staleTime: 60_000,
  });

  if (staffAuthed) {
    // Broken / incomplete staff session — do not render live-ops UI.
    if (!restaurantId) {
      return (
        <Navigate
          to={buildStaffLoginPath(getStaffRestaurantSlug(), getStaffBranchCode())}
          replace
        />
      );
    }

    if (staffSaas.isLoading) {
      return <GuardLoading />;
    }

    if (staffSaas.isError || !staffSaas.liveOpsAllowed) {
      return (
        <SaasLiveOpsDenied
          audience="staff"
          backPath="/restaurant-staff"
          backLabel="Back to staff dashboard"
        />
      );
    }

    return <>{children}</>;
  }

  // Owner path: restaurant scope is required to evaluate the subscription.
  // OwnerPanelProvider already blocks until restaurants load — null here means
  // no restaurant is selected (not "still loading").
  if (!restaurantId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Select a restaurant</p>
          <p className="mt-2">
            Choose a restaurant (and branch) in the owner panel before opening Live Orders,
            POS, or KDS.
          </p>
          <Button asChild className="mt-4 w-full rounded-xl" variant="outline">
            <Link to="/restaurant-panel">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (ownerQuery.isLoading) {
    return <GuardLoading />;
  }

  if (ownerQuery.isError || !ownerQuery.data) {
    return (
      <SaasLiveOpsDenied
        audience="owner"
        backPath="/restaurant-panel"
        backLabel="Back to dashboard"
      />
    );
  }

  if (liveOpsAllowed(ownerQuery.data)) {
    return <>{children}</>;
  }

  return (
    <SaasLiveOpsDenied
      audience="owner"
      backPath="/restaurant-panel"
      backLabel="Back to dashboard"
    />
  );
};

export default SaasLiveOpsGuard;
