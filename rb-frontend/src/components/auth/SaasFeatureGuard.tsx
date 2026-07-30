import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CreditCard, LockKeyhole } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { useBranchContext } from '@/hooks/useBranchContext';
import { featureEnabled, type SaasFeatureCode } from '@/lib/saasBillingUtils';
import { isStaffAuthenticated } from '@/lib/staffAuth';
import { saasBillingApi, type RestaurantSubscription } from '@/services/saasBillingApi';
import { useStaffSaasAccess } from '@/hooks/useStaffSaasAccess';

type SaasFeatureGuardProps = {
  feature: SaasFeatureCode;
  children: ReactNode;
  featureLabel?: string;
};

const FEATURE_LABELS: Record<SaasFeatureCode, string> = {
  pos: 'POS',
  kds: 'KDS',
  kiosk: 'Kiosk',
  captain_app: 'Captain App',
  delivery: 'Delivery',
};

const SaasFeatureGuard = ({ feature, children, featureLabel }: SaasFeatureGuardProps) => {
  const owner = useOwnerPanelContext(true);
  const { restaurantId: ctxRestaurantId, branchId: ctxBranchId } = useBranchContext();
  const staffAuthed = isStaffAuthenticated();
  const staffSaas = useStaffSaasAccess();

  const restaurantId = owner?.restaurantId ?? ctxRestaurantId ?? null;
  const branchId = owner?.activeBranch?.id ?? ctxBranchId ?? null;
  const label = featureLabel ?? FEATURE_LABELS[feature];

  const ownerQuery = useQuery({
    queryKey: ['saas-subscription', restaurantId, branchId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!, branchId ?? undefined),
    enabled: !!restaurantId && !staffAuthed,
    staleTime: 60_000,
  });

  if (staffAuthed) {
    if (staffSaas.isLoading) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white">
          <p className="text-sm text-gray-500">Loading...</p>
        </div>
      );
    }
    const status = (staffSaas.access?.status ?? null) as RestaurantSubscription['status'] | null;
    const features = staffSaas.features;
    if (!featureEnabled({ status: status ?? undefined, access: { features } }, feature)) {
      return (
        <PurchaseRequiredModal
          label={label}
          audience="staff"
          backPath="/restaurant-staff"
          backLabel="Back to staff dashboard"
        />
      );
    }
    return <>{children}</>;
  }

  // Owner: never pass through without restaurant scope (same rule as SaasLiveOpsGuard).
  if (!restaurantId) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-700">
          <p className="text-lg font-semibold text-slate-900">Select a restaurant</p>
          <p className="mt-2">
            Choose a restaurant in the owner panel before using {label}.
          </p>
          <Button asChild className="mt-6 w-full rounded-xl" variant="outline">
            <Link to="/restaurant-panel">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (ownerQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!featureEnabled(ownerQuery.data, feature)) {
    return (
      <PurchaseRequiredModal
        label={label}
        audience="owner"
        backPath="/restaurant-panel"
        backLabel="Back to dashboard"
      />
    );
  }

  return <>{children}</>;
};
function PurchaseRequiredModal({
  label,
  audience,
  backPath,
  backLabel,
}: {
  label: string;
  audience: 'owner' | 'staff';
  backPath: string;
  backLabel: string;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-orange-100 bg-white p-8 text-center shadow-lg shadow-orange-100/50">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-orange-50 text-orange-500">
          <LockKeyhole className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-slate-900">Purchase to unlock {label}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {audience === 'staff'
            ? `${label} is not enabled for this branch. Ask the owner to purchase a plan or add-on under Plans & Billing.`
            : `${label} is restricted until you purchase a plan or enable it as an add-on for this branch.`}
        </p>
        {audience === 'owner' ? (
          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <CreditCard className="h-4 w-4" />
            <span>You can buy a full plan or add-ons only.</span>
          </div>
        ) : null}
        <div className="mt-6 flex flex-col gap-2">
          {audience === 'owner' ? (
            <>
              <Button asChild className="w-full rounded-xl bg-orange-500 hover:bg-orange-600">
                <Link to="/restaurant-panel/billing/plans">Purchase a plan</Link>
              </Button>
              <Button asChild variant="outline" className="w-full rounded-xl">
                <Link to="/restaurant-panel/billing/addons">Use add-ons only</Link>
              </Button>
            </>
          ) : null}
          <Button
            asChild
            variant={audience === 'staff' ? 'default' : 'ghost'}
            className="w-full rounded-xl"
          >
            <Link to={backPath}>{backLabel}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default SaasFeatureGuard;
