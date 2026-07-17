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

  if (data?.status === 'active' && data.plan_detail) {
    return (
      <Link
        to="/restaurant-panel/account?tab=subscription"
        className={cn(
          'hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 sm:inline-flex',
        )}
        title="View billing plans"
      >
        <CreditCard className="h-3.5 w-3.5" />
        {data.plan_detail.name}
      </Link>
    );
  }

  if (data && needsPlanSelection(data)) {
    return (
      <Link
        to="/restaurant-panel/billing/plans"
        className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100 sm:inline-flex"
        title="Choose a subscription plan"
      >
        <CreditCard className="h-3.5 w-3.5" />
        Pick a plan
      </Link>
    );
  }

  if (data && isPendingActivationWithPlan(data) && data.plan_detail) {
    const checkoutPath = resumeCheckoutPath(data);
    if (!checkoutPath) return null;
    return (
      <Link
        to={checkoutPath}
        className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100 sm:inline-flex"
        title="Complete plan activation"
      >
        <CreditCard className="h-3.5 w-3.5" />
        Activate {data.plan_detail.name}
      </Link>
    );
  }

  return null;
};

export default SubscriptionPlanBadge;
