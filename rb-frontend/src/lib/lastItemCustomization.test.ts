import { describe, expect, it } from 'vitest';

import {
  findLastCustomizationInOrders,
  formatRepeatCustomizationLines,
  resolveLastItemCustomization,
} from '@/lib/lastItemCustomization';
import type { APIMenuItem } from '@/types/customer';
import type { TakeawayOrder } from '@/types/order';

const menuItem: APIMenuItem = {
  id: 101,
  name: 'Margherita Pizza',
  slug: 'margherita-pizza',
  description: '',
  image: '',
  food_type: 'veg',
  item_type: 'standard',
  base_price: '199.00',
  discount_percent: '0',
  discounted_price: '199.00',
  is_available: true,
  is_featured: false,
  prep_time_minutes: null,
  calories: null,
  tags: [],
  variants: [
    { id: 1, name: 'Regular', price: '199.00', is_default: true },
    { id: 2, name: 'Large', price: '299.00', is_default: false },
  ],
  addon_groups: [
    {
      id: 10,
      name: 'Extra toppings',
      is_required: false,
      min_select: 0,
      max_select: 2,
      options: [{ id: 501, name: 'Extra cheese', price: '40.00' }],
    },
  ],
};

const order: TakeawayOrder = {
  id: 900,
  order_number: 'RB-900',
  restaurant: 1,
  restaurant_name: 'Test',
  branch: 7,
  branch_name: 'Main',
  service_type: 'delivery',
  status: 'completed',
  subtotal: '239',
  tax_amount: '0',
  discount_amount: '0',
  total_amount: '239',
  payment_status: 'paid',
  payment_method: 'upi',
  special_instructions: '',
  cancelled_reason: '',
  scheduled_pickup_time: null,
  created_at: '2026-08-16T10:00:00.000Z',
  items: [
    {
      id: 1,
      menu_item: 101,
      variant: 1,
      menu_item_name: 'Margherita Pizza',
      variant_name: 'Regular',
      quantity: 2,
      unit_price: '119.50',
      selected_addons: [{ id: 501, name: 'Extra cheese', price: '40.00' }],
      addons_total: '40.00',
      item_total: '239.00',
      special_instructions: 'Less spicy',
    },
  ],
} as TakeawayOrder;

describe('lastItemCustomization', () => {
  it('finds the most recent matching order line for a branch', () => {
    const result = findLastCustomizationInOrders([order], menuItem, 7);

    expect(result).toMatchObject({
      variant_id: 1,
      selected_addons: [501],
      special_instructions: 'Less spicy',
      quantity: 2,
      source: 'order',
    });
  });

  it('formats repeat summary lines for the repeat sheet card', () => {
    const customization = resolveLastItemCustomization(menuItem, 7, [order]);
    expect(customization).not.toBeNull();

    const lines = formatRepeatCustomizationLines(menuItem, customization!);
    expect(lines).toEqual([
      'Size: Regular',
      'Extra toppings: Extra cheese',
      'Cooking request: Less spicy',
    ]);
  });
});
