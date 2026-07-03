import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  confirmCheckoutPaymentWithRecovery,
  fetchRecoveredCheckoutOrder,
} from '@/lib/checkoutPaymentRecovery';
import * as pendingStorage from '@/lib/pendingCheckoutSession';
import { checkoutPaymentApi } from '@/services/checkoutPaymentApi';

describe('confirmCheckoutPaymentWithRecovery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(pendingStorage, 'setPendingCheckoutSession').mockImplementation(() => {});
    vi.spyOn(pendingStorage, 'clearPendingCheckoutSession').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns verify result when verify succeeds', async () => {
    const verify = vi.fn().mockResolvedValue({ order_number: 'RB-100' });
    const pollStatus = vi.fn();

    const result = await confirmCheckoutPaymentWithRecovery({
      sessionId: 'sess-1',
      verify,
      pollStatus,
      maxAttempts: 3,
      intervalMs: 1000,
    });

    expect(result).toEqual({ order_number: 'RB-100' });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(pollStatus).not.toHaveBeenCalled();
    expect(pendingStorage.clearPendingCheckoutSession).toHaveBeenCalledWith('sess-1');
  });

  it('polls status when verify fails and returns recovered order', async () => {
    const verify = vi.fn().mockRejectedValue(new Error('network'));
    const pollStatus = vi
      .fn()
      .mockResolvedValueOnce({ paid: false, status: 'pending' })
      .mockResolvedValueOnce({
        paid: true,
        status: 'paid',
        order: { order_number: 'RB-200' },
      });

    const promise = confirmCheckoutPaymentWithRecovery({
      sessionId: 'sess-2',
      verify,
      pollStatus,
      maxAttempts: 5,
      intervalMs: 1000,
      totalTimeoutMs: 30_000,
    });

    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);

    await expect(promise).resolves.toEqual({ order_number: 'RB-200' });
    expect(pendingStorage.setPendingCheckoutSession).toHaveBeenCalledWith('sess-2');
  });

  it('throws after exhausting poll attempts', async () => {
    const verify = vi.fn().mockRejectedValue(new Error('timeout'));
    const pollStatus = vi.fn().mockResolvedValue({ paid: false, status: 'pending' });

    const promise = confirmCheckoutPaymentWithRecovery({
      sessionId: 'sess-3',
      verify,
      pollStatus,
      maxAttempts: 2,
      intervalMs: 500,
      totalTimeoutMs: 5_000,
    });

    const assertion = expect(promise).rejects.toThrow('Payment verification failed');
    await vi.advanceTimersByTimeAsync(500);
    await vi.advanceTimersByTimeAsync(500);
    await assertion;
  });

  it('uses reconcile then status when recovering without custom poll handlers', async () => {
    vi.spyOn(checkoutPaymentApi, 'reconcile').mockResolvedValue({
      data: {
        reconciled: [{ session_id: 'sess-4', reference: 'ref', order: { order_number: 'RB-400' } }],
        count: 1,
      },
    } as never);
    vi.spyOn(checkoutPaymentApi, 'status');

    const order = await fetchRecoveredCheckoutOrder('sess-4');

    expect(order).toEqual({ order_number: 'RB-400' });
    expect(checkoutPaymentApi.reconcile).toHaveBeenCalledWith('sess-4');
    expect(checkoutPaymentApi.status).not.toHaveBeenCalled();
  });
});
