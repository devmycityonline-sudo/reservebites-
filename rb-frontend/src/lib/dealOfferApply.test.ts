import { describe, expect, it, vi } from 'vitest';

import { STALE_DEAL_MESSAGE, validateAndStageDealOffer } from '@/lib/dealOfferApply';

const baseContext = {
  restaurantId: 42,
  branchId: 7,
  orderAmount: 500,
  menuItemIds: [1, 2],
  categoryIds: [10],
  serviceType: 'delivery',
};

describe('validateAndStageDealOffer', () => {
  it('stages the code only when validation succeeds', async () => {
    const setPendingOffer = vi.fn();
    const validate = vi.fn().mockResolvedValue({
      data: { valid: true, errors: [], discount_amount: '50', free_delivery: false },
    });

    const result = await validateAndStageDealOffer(
      'DEADCODE',
      baseContext,
      { validate, setPendingOffer },
    );

    expect(result).toEqual({ ok: true, code: 'DEADCODE' });
    expect(setPendingOffer).toHaveBeenCalledWith({ code: 'DEADCODE', restaurantId: 42 });
    expect(validate).toHaveBeenCalledWith('DEADCODE', expect.objectContaining({ restaurantId: 42 }));
  });

  it('returns an error and does not stage when the linked offer is dead', async () => {
    const setPendingOffer = vi.fn();
    const validate = vi.fn().mockResolvedValue({
      data: {
        valid: false,
        errors: ['This offer is no longer available.'],
        discount_amount: '0',
        free_delivery: false,
      },
    });

    const result = await validateAndStageDealOffer(
      'EXPIRED',
      baseContext,
      { validate, setPendingOffer },
    );

    expect(result).toEqual({ ok: false, error: 'This offer is no longer available.' });
    expect(setPendingOffer).not.toHaveBeenCalled();
  });

  it('falls back to stale-deal copy when validation returns no errors', async () => {
    const setPendingOffer = vi.fn();
    const validate = vi.fn().mockResolvedValue({
      data: { valid: false, errors: [], discount_amount: '0', free_delivery: false },
    });

    const result = await validateAndStageDealOffer(
      'GONE',
      baseContext,
      { validate, setPendingOffer },
    );

    expect(result).toEqual({ ok: false, error: STALE_DEAL_MESSAGE });
    expect(setPendingOffer).not.toHaveBeenCalled();
  });
});
