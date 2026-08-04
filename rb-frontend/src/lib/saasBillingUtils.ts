import type { RestaurantSubscription } from '@/services/saasBillingApi';

export type SaasFeatureCode = 'pos' | 'kds' | 'kiosk' | 'captain_app' | 'delivery';

type SubPick = Pick<RestaurantSubscription, 'status' | 'plan'> & {
  access?: {
    live_ops_allowed?: boolean;
    needs_plan_selection?: boolean;
    features?: Partial<Record<SaasFeatureCode, boolean>>;
  };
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
  // Fail closed: missing subscription / access → deny live ops.
  if (!sub) return false;
  if (sub.access?.live_ops_allowed != null) return Boolean(sub.access.live_ops_allowed);
  return false;
}

/**
 * Before purchase (trial / pending): keep every sidebar item visible.
 * After purchase (active / past_due): hide modules not bought for the branch.
 */
export function shouldFilterOwnerNavByFeatures(sub: SubPick | null | undefined): boolean {
  if (!sub) return false;
  return sub.status === 'active' || sub.status === 'past_due';
}

/** Feature follows access.features from the API only after purchase. */
export function featureEnabled(
  sub: SubPick | null | undefined,
  code: SaasFeatureCode,
): boolean {
  if (!sub) return true;
  if (!shouldFilterOwnerNavByFeatures(sub)) return true;
  const features = sub.access?.features;
  if (!features) return true;
  return Boolean(features[code]);
}
