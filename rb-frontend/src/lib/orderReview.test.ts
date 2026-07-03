import { describe, expect, it } from 'vitest';

import {
  canShowOrderReviewTrigger,
  canShowReviewedBadge,
  isRateableOrderStatus,
  RATEABLE_STATUSES,
} from '@/lib/orderReview';

describe('orderReview helpers', () => {
  it('identifies rateable statuses', () => {
    expect(RATEABLE_STATUSES.has('delivered')).toBe(true);
    expect(RATEABLE_STATUSES.has('completed')).toBe(true);
    expect(isRateableOrderStatus('preparing')).toBe(false);
  });

  it('shows rate trigger only for eligible unreviewed orders', () => {
    expect(canShowOrderReviewTrigger({ status: 'completed', has_review: false })).toBe(true);
    expect(canShowOrderReviewTrigger({ status: 'completed', has_review: true })).toBe(false);
    expect(canShowOrderReviewTrigger({ status: 'pending', has_review: false })).toBe(false);
  });

  it('shows reviewed badge only for eligible reviewed orders', () => {
    expect(canShowReviewedBadge({ status: 'delivered', has_review: true })).toBe(true);
    expect(canShowReviewedBadge({ status: 'delivered', has_review: false })).toBe(false);
    expect(canShowReviewedBadge({ status: 'ready', has_review: true })).toBe(false);
  });
});
