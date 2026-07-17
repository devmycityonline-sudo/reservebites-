import type { RestaurantSubscription } from '@/services/saasBillingApi';

type SubPick = Pick<RestaurantSubscription, 'status' | 'plan'> & {
  access?: { live_ops_allowed?: boolean; needs_plan_selection?: boolean };
};

/** pending_activation with a plan chosen but payment not completed. */
export function isPendingActivationWithPlan(sub: SubPick): boolean {
  return sub.status === 'pending_activation' && sub.plan != null;
}

/** pending_activation with no plan (e.g. trial disabled at signup). */
export function needsPlanSelection(sub: SubPick): boolean {
  if (sub.access?.needs_plan_selection != null) return sub.access.needs_plan_selection;
  return sub.status === 'pending_activation' && sub.plan == null;
}

export function liveOpsAllowed(sub: SubPick | null | undefined): boolean {
  if (!sub) return true;
  if (sub.access?.live_ops_allowed != null) return sub.access.live_ops_allowed;
  return !needsPlanSelection(sub);
}
