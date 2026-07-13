import { describe, expect, it } from 'vitest';

import {
  computeBranchMonthlyDeviceCost,
  type DevicePricingConfig,
} from './deviceProvisioningApi';

const pricing: DevicePricingConfig = {
  per_outlet_price: '2000.00',
  kiosk_addon_price: '500.00',
  pos_addon_price: '400.00',
  kds_addon_price: '300.00',
};

describe('computeBranchMonthlyDeviceCost', () => {
  it('matches backend formula for default 1/1/1 devices', () => {
    expect(computeBranchMonthlyDeviceCost({ kiosk: 1, pos: 1, kds: 1 }, pricing)).toBe(2000);
  });

  it('matches backend formula for extra kiosk and kds', () => {
    // 2000 + 1*500 + 2*300 = 3100
    expect(computeBranchMonthlyDeviceCost({ kiosk: 2, pos: 1, kds: 3 }, pricing)).toBe(3100);
  });

  it('matches backend formula when only kds addon price changes', () => {
    const higherKds: DevicePricingConfig = { ...pricing, kds_addon_price: '500.00' };
    // 2000 + 2*500 = 3000
    expect(computeBranchMonthlyDeviceCost({ kiosk: 1, pos: 1, kds: 3 }, higherKds)).toBe(3000);
  });
});
