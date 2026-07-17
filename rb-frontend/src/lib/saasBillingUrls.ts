import type { RestaurantSubscription } from '@/services/saasBillingApi';

export const ACTIVATION_CANCELLED = 'ACTIVATION_CANCELLED';

export function resumeCheckoutPath(
  sub: Pick<RestaurantSubscription, 'plan' | 'billing_cycle'>,
): string | null {
  if (!sub.plan) return null;
  return `/restaurant-panel/billing/checkout?planId=${sub.plan}&cycle=${sub.billing_cycle}`;
}

export function reactivateCheckoutPath(
  sub: Pick<RestaurantSubscription, 'plan' | 'billing_cycle'>,
): string | null {
  if (!sub.plan) return null;
  return `/restaurant-panel/billing/checkout?planId=${sub.plan}&cycle=${sub.billing_cycle}&reactivate=1`;
}
