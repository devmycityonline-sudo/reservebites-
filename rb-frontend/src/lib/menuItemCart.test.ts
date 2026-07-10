import { describe, expect, it } from 'vitest';

import {
  getCartQuantityForMenuItem,
  getSimpleCartLine,
  menuItemNeedsCustomization,
} from '@/lib/menuItemCart';
import type { CartItemAPI } from '@/types/customer';

describe('menuItemCart', () => {
  it('detects customization when variants or add-ons exist', () => {
    expect(menuItemNeedsCustomization({ item_type: 'standard', variants: [], addon_groups: [] })).toBe(false);
    expect(menuItemNeedsCustomization({ item_type: 'combo', variants: [], addon_groups: [] })).toBe(false);
    expect(
      menuItemNeedsCustomization({
        item_type: 'standard',
        variants: [{ id: 1, name: 'Regular', price: '100', is_default: true }],
        addon_groups: [],
      }),
    ).toBe(true);
    expect(
      menuItemNeedsCustomization({
        item_type: 'standard',
        variants: [],
        addon_groups: [{ id: 1, name: 'Extras', is_required: false, min_select: 0, max_select: 1, options: [{ id: 2, name: 'Cheese', price: '20' }] }],
      }),
    ).toBe(true);
  });

  it('sums cart quantity by menu item id', () => {
    const items: CartItemAPI[] = [
      {
        id: 1,
        menu_item: 10,
        menu_item_name: 'Pizza',
        menu_item_image: '',
        variant: null,
        variant_name: null,
        quantity: 2,
        selected_addons: [],
        addon_labels: [],
        special_instructions: '',
        unit_price: '100',
        item_total: '200',
      },
      {
        id: 2,
        menu_item: 10,
        menu_item_name: 'Pizza',
        menu_item_image: '',
        variant: 5,
        variant_name: 'Large',
        quantity: 1,
        selected_addons: [],
        addon_labels: [],
        special_instructions: '',
        unit_price: '150',
        item_total: '150',
      },
    ];

    expect(getCartQuantityForMenuItem(items, 10)).toBe(3);
    expect(getSimpleCartLine(items, 10)?.id).toBe(1);
  });
});
