import { describe, expect, it } from 'vitest';

import { getRestaurantDetailPath } from '@/lib/restaurantBranch';

describe('getRestaurantDetailPath', () => {
  it('deep-links to a specific menu item for carousel / dish search', () => {
    expect(getRestaurantDetailPath('trattoria-roma', 17, { item: 42 })).toBe(
      '/restaurant/trattoria-roma?branch=17&item=42',
    );
  });

  it('keeps mode and offer while adding item', () => {
    const path = getRestaurantDetailPath('trattoria-roma', 17, {
      mode: 'delivery',
      offer: 'SAVE10',
      item: 9,
    });
    expect(path).toContain('branch=17');
    expect(path).toContain('mode=delivery');
    expect(path).toContain('offer=SAVE10');
    expect(path).toContain('item=9');
  });
});
