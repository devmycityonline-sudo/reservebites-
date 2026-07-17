import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock, CreditCard } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { needsPlanSelection } from '@/lib/saasBillingUtils';
import { cn } from '@/lib/utils';
import { saasBillingApi } from '@/services/saasBillingApi';

type TrialBannerProps = {
  /** Compact pill for the top navbar instead of a full-width banner. */
  variant?: 'banner' | 'compact';
};

const toastKey = (restaurantId: number, status: string) =>
  `rb-saas-status-toast:${restaurantId}:${status}`;

const TrialBanner = ({ variant = 'banner' }: TrialBannerProps) => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const navigate = useNavigate();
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

  useEffect(() => {
    if (!data || !restaurantId || onAccountSubscription || onBilling) return;

    const key = toastKey(restaurantId, data.status);
    if (sessionStorage.getItem(key)) return;

    if (data.status === 'past_due') {
      sessionStorage.setItem(key, '1');
      toast.error('Billing past due', {
        description: 'Activate a plan to restore full access.',
        action: {
          label: 'Choose plan',
          onClick: () => navigate('/restaurant-panel/billing/plans'),
        },
        duration: 8_000,
      });
      return;
    }

    if (needsPlanSelection(data)) {
      sessionStorage.setItem(key, '1');
      toast.message('Choose a plan to unlock modules', {
        description: 'You can start with add-ons only — no base plan required.',
        action: {
          label: 'View plans',
          onClick: () => navigate('/restaurant-panel/billing/plans'),
        },
        duration: 7_000,
      });
      return;
    }

    if (data.status === 'trial') {
      const daysLeft = data.trial_days_remaining ?? data.access?.trial_days_remaining;
      sessionStorage.setItem(key, '1');
      toast.message(
        daysLeft != null
          ? `Free trial · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
          : 'You are on a free trial',
        {
          description: 'Full access while you try ReserveBites. No charge until you pick a plan.',
          action: {
            label: 'View plans',
            onClick: () => navigate('/restaurant-panel/billing/plans'),
          },
          duration: 6_000,
        },
      );
    }
  }, [data, restaurantId, onAccountSubscription, onBilling, navigate]);

  if (!data) return null;

  if (onAccountSubscription) return null;

  if (variant === 'compact') {
    if (data.status === 'past_due') {
      return (
        <Link
          to="/restaurant-panel/billing/plans"
          className={cn(
            'inline-flex max-w-full items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800 transition hover:bg-red-100 sm:gap-1.5 sm:px-2.5 sm:text-xs',
          )}
          title="Billing past due — activate a plan to restore full access"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Past due</span>
        </Link>
      );
    }

    if (needsPlanSelection(data)) {
      return (
        <Link
          to="/restaurant-panel/billing/plans"
          className={cn(
            'inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 sm:gap-1.5 sm:px-2.5 sm:text-xs',
          )}
          title="Choose a plan or add-ons to unlock modules"
        >
          <CreditCard className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Pick a plan</span>
        </Link>
      );
    }

    if (data.status !== 'trial') return null;

    const compactDaysLeft = data.trial_days_remaining ?? data.access?.trial_days_remaining;
    return (
      <Link
        to="/restaurant-panel/billing/plans"
        className={cn(
          'inline-flex max-w-full items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-800 transition hover:bg-orange-100 sm:gap-1.5 sm:px-2.5 sm:text-xs',
        )}
        title="Free trial — no charge until you pick a plan. Click to view plans."
      >
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {compactDaysLeft != null ? (
            <>
              <span className="sm:hidden">Trial · {compactDaysLeft}d</span>
              <span className="hidden sm:inline">
                Trial · {compactDaysLeft} day{compactDaysLeft === 1 ? '' : 's'} left
              </span>
            </>
          ) : (
            'Free trial'
          )}
        </span>
      </Link>
    );
  }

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
