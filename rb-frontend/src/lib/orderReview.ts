import type { TakeawayOrderStatus } from '@/types/order';

export const RATEABLE_STATUSES = new Set<TakeawayOrderStatus>(['delivered', 'completed']);

export function isRateableOrderStatus(status: string): boolean {
  return RATEABLE_STATUSES.has(status as TakeawayOrderStatus);
}

export function canShowOrderReviewTrigger(order: {
  status: string;
  has_review?: boolean;
}): boolean {
  return isRateableOrderStatus(order.status) && !order.has_review;
}

export function canShowReviewedBadge(order: {
  status: string;
  has_review?: boolean;
}): boolean {
  return isRateableOrderStatus(order.status) && Boolean(order.has_review);
}
