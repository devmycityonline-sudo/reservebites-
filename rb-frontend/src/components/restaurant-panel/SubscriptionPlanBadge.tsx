import { useQuery } from '@tanstack/react-query';
import { CreditCard, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { resumeCheckoutPath } from '@/lib/saasBillingUrls';
import { isPendingActivationWithPlan, needsPlanSelection } from '@/lib/saasBillingUtils';
import { cn } from '@/lib/utils';
import { saasBillingApi } from '@/services/saasBillingApi';

const SubscriptionPlanBadge = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;

  const { data, isLoading } = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: !!restaurantId,
    staleTime: 60_000,
  });

  if (!restaurantId || isLoading) {
    return isLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null;
  }

  if (data?.status === 'active') {
    const label = data.plan_detail?.name ?? 'Add-ons active';
    return (
      <Link
        to="/restaurant-panel/account?tab=subscription"
        className={cn(
          'inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-100 sm:gap-1.5 sm:px-2.5 sm:text-xs',
        )}
        title="View billing plans"
      >
        <CreditCard className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </Link>
    );
  }

  if (data && needsPlanSelection(data)) {
    // TrialBanner compact already shows "Pick a plan".
    return null;
  }

  if (data && isPendingActivationWithPlan(data) && data.plan_detail) {
    const checkoutPath = resumeCheckoutPath(data);
    if (!checkoutPath) return null;
    return (
      <Link
        to={checkoutPath}
        className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 transition hover:bg-amber-100 sm:gap-1.5 sm:px-2.5 sm:text-xs"
        title="Complete plan activation"
      >
        <CreditCard className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Activate {data.plan_detail.name}</span>
      </Link>
    );
  }

  if (data?.status === 'cancelled') {
    return (
      <Link
        to="/restaurant-panel/billing/plans"
        className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 sm:gap-1.5 sm:px-2.5 sm:text-xs"
        title="Subscription cancelled — view plans"
      >
        <CreditCard className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Cancelled</span>
      </Link>
    );
  }

  return null;
};

export default SubscriptionPlanBadge;
