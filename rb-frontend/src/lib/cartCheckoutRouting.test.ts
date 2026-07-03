import { describe, expect, it } from 'vitest';

import { resolveCartCheckoutPath, shouldRedirectCheckoutAway } from './cartCheckoutRouting';

describe('cartCheckoutRouting', () => {
  it('sends drive-through carts to the dedicated restaurant flow', () => {
    expect(resolveCartCheckoutPath('drive_through', 'spice-garden')).toBe(
      '/restaurant/spice-garden/drive-through',
    );
  });

  it('falls back to drive-through hub when slug is missing', () => {
    expect(resolveCartCheckoutPath('drive_through', null)).toBe('/drive-through');
  });

  it('keeps delivery and takeaway on /checkout', () => {
    expect(resolveCartCheckoutPath('delivery', 'spice-garden')).toBe('/checkout');
    expect(resolveCartCheckoutPath('takeaway', 'spice-garden')).toBe('/checkout');
    expect(resolveCartCheckoutPath('dine_in', 'spice-garden')).toBe('/checkout');
  });

  it('flags drive-through for checkout redirect guard', () => {
    expect(shouldRedirectCheckoutAway('drive_through')).toBe(true);
    expect(shouldRedirectCheckoutAway('delivery')).toBe(false);
  });
});
