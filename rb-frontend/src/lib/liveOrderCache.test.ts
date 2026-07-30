import { describe, expect, it, vi } from 'vitest';

import { invalidateLiveOrderCaches } from '@/lib/liveOrderCache';

describe('invalidateLiveOrderCaches', () => {
  it('no-ops when restaurant or branch is missing', () => {
    const invalidateQueries = vi.fn();
    invalidateLiveOrderCaches({ invalidateQueries } as never, null, 1);
    invalidateLiveOrderCaches({ invalidateQueries } as never, 1, undefined);
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it('invalidates staff and owner live-order boards for the branch', () => {
    const invalidateQueries = vi.fn();
    invalidateLiveOrderCaches({ invalidateQueries } as never, 14, 17);

    const keys = invalidateQueries.mock.calls.map((call) => call[0].queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        ['kds-queue', 14, 17],
        ['kds-aggregate', 14, 17],
        ['delivery-orders', 14, 17],
        ['owner-hub-takeaway', 14, 17],
        ['owner-hub-kds', 14, 17],
        ['takeaway-queue', 14, 17],
        ['staff-drive-through-queue', 14, 17],
        ['owner-drive-through-queue', 14, 17],
        ['pos-drive-through-queue', 14, 17],
      ]),
    );
  });
});
