import StatusPill, { type StatusTone } from '@/components/panel/StatusPill';
import type { RestaurantSubscription } from '@/services/saasBillingApi';

type SubPick = Pick<RestaurantSubscription, 'status' | 'cancel_at_period_end'>;

export function subscriptionStatusMeta(
  status: RestaurantSubscription['status'],
  cancelAtPeriodEnd = false,
): { label: string; tone: StatusTone } {
  if (status === 'active' && cancelAtPeriodEnd) {
    return { label: 'Cancelling', tone: 'amber' };
  }
  switch (status) {
    case 'active':
      return { label: 'Active', tone: 'green' };
    case 'pending_activation':
      return { label: 'Pending activation', tone: 'amber' };
    case 'past_due':
      return { label: 'Past due', tone: 'red' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'slate' };
    case 'trial':
    default:
      return { label: 'Trial', tone: 'blue' };
  }
}

export function isSubscriptionCancelling(sub?: SubPick | null): boolean {
  return Boolean(sub?.status === 'active' && sub.cancel_at_period_end);
}

const SubscriptionStatusBadge = ({
  status,
  cancelAtPeriodEnd = false,
}: {
  status: RestaurantSubscription['status'];
  cancelAtPeriodEnd?: boolean;
}) => {
  const meta = subscriptionStatusMeta(status, cancelAtPeriodEnd);
  return <StatusPill label={meta.label} tone={meta.tone} />;
};

export default SubscriptionStatusBadge;
