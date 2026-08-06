import { describe, expect, it } from 'vitest';

import { liveOpsAllowed } from '@/lib/saasBillingUtils';

describe('liveOpsAllowed', () => {
  it('fails closed when subscription is missing', () => {
    expect(liveOpsAllowed(null)).toBe(false);
    expect(liveOpsAllowed(undefined)).toBe(false);
  });

  it('fails closed when access.live_ops_allowed is missing', () => {
    expect(liveOpsAllowed({ status: 'active', plan: 1 })).toBe(false);
    expect(liveOpsAllowed({ status: 'trial', plan: null, access: {} })).toBe(false);
  });

  it('respects explicit access.live_ops_allowed', () => {
    expect(
      liveOpsAllowed({
        status: 'trial',
        plan: null,
        access: { live_ops_allowed: true },
      }),
    ).toBe(true);
    expect(
      liveOpsAllowed({
        status: 'trial',
        plan: null,
        access: { live_ops_allowed: false },
      }),
    ).toBe(false);
  });
});
