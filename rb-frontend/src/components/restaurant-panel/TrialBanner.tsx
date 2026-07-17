import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock, CreditCard } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { needsPlanSelection } from '@/lib/saasBillingUtils';
import { saasBillingApi } from '@/services/saasBillingApi';

const TrialBanner = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const location = useLocation();
  const onBilling = location.pathname.startsWith('/restaurant-panel/billing');
  const onAccountSubscription =
    location.pathname.startsWith('/restaurant-panel/account') &&
    new URLSearchParams(location.search).get('tab') === 'subscription';

  const { data } = useQuery({
    queryKey: ['saas-subscription', restaurantId],
    queryFn: () => saasBillingApi.getSubscription(restaurantId!),
    enabled: !!restaurantId,
    staleTime: 60_000,
  });

  if (!data) return null;

  if (onAccountSubscription) return null;

  if (data.status === 'past_due') {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Billing past due — limited access.</span> Activate a
            plan to restore full access and change extras.
          </p>
        </div>
        {!onBilling ? (
          <Button asChild size="sm" className="rounded-xl bg-orange-500 hover:bg-orange-600">
            <Link to="/restaurant-panel/billing/plans">Choose a plan</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  if (needsPlanSelection(data)) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <div className="flex items-start gap-2">
          <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            <span className="font-semibold">Choose a plan or add-ons to unlock modules.</span> You
            can buy only POS, KDS, Kiosk, Captain App, or Delivery — no base plan required.
          </p>
        </div>
        {!onBilling ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" className="rounded-xl bg-orange-500 hover:bg-orange-600">
              <Link to="/restaurant-panel/billing/plans">View plans</Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="rounded-xl">
              <Link to="/restaurant-panel/billing/addons">Branch add-ons</Link>
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (data.status !== 'trial') return null;

  const daysLeft = data.trial_days_remaining ?? data.access?.trial_days_remaining;
  const periodDays = data.access?.trial_period_days;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-950">
      <div className="flex items-start gap-2">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
        <p>
          <span className="font-semibold">
            {periodDays != null ? `${periodDays}-day free trial` : 'Free trial'}
          </span>
          {daysLeft != null
            ? ` — ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`
            : '.'}{' '}
          Full access while you try ReserveBites.
          {onBilling
            ? ' Activate below when you are ready — no charge until then.'
            : ' No charge until you pick a plan.'}
        </p>
      </div>
      {!onBilling ? (
        <Button asChild size="sm" variant="outline" className="rounded-xl border-orange-300">
          <Link to="/restaurant-panel/billing/plans">View plans</Link>
        </Button>
      ) : null}
    </div>
  );
};

export default TrialBanner;
