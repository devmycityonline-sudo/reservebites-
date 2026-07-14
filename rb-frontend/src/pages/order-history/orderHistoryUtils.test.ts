import { describe, expect, it } from 'vitest';

import type { TakeawayOrder } from '@/types/order';

import {
  countOrdersByTab,
  filterOrdersByTab,
  formatOrderItemsHeading,
  getExtraItemCount,
  getPrimaryOrderItem,
  getPrimaryOrderImage,
  orderProgressStepIndex,
  getOrderProgressSteps,
} from './orderHistoryUtils';

const baseOrder = (overrides: Partial<TakeawayOrder> = {}): TakeawayOrder => ({
  id: 1,
  order_number: 'RB-1001',
  restaurant: 1,
  restaurant_name: 'Spice Hub',
  branch: 1,
  branch_name: 'Main',
  service_type: 'delivery',
  status: 'preparing',
  subtotal: '100.00',
  tax_amount: '5.00',
  discount_amount: '0.00',
  total_amount: '105.00',
  payment_status: 'paid',
  payment_method: 'upi',
  special_instructions: '',
  cancelled_reason: '',
  scheduled_pickup_time: null,
  estimated_ready_at: null,
  picked_up_at: null,
  cancelled_at: null,
  version: 1,
  customer_name: 'Guest',
  customer_phone: '9999999999',
  items: [],
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
  ...overrides,
});

describe('orderHistoryUtils', () => {
  it('filters orders by tab', () => {
    const orders = [
      baseOrder({ id: 1, status: 'preparing' }),
      baseOrder({ id: 2, status: 'completed' }),
      baseOrder({ id: 3, status: 'cancelled' }),
    ];

    expect(filterOrdersByTab(orders, 'active')).toHaveLength(1);
    expect(filterOrdersByTab(orders, 'delivered')).toHaveLength(1);
    expect(filterOrdersByTab(orders, 'cancelled')).toHaveLength(1);
    expect(countOrdersByTab(orders)).toEqual({
      all: 3,
      active: 1,
      delivered: 1,
      cancelled: 1,
    });
  });

  it('picks highest-quantity item image first', () => {
    const order = baseOrder({
      items: [
        {
          id: 1,
          menu_item: 1,
          variant: null,
          menu_item_name: 'Naan',
          menu_item_image: 'https://example.com/naan.jpg',
          variant_name: '',
          quantity: 1,
          unit_price: '50.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '50.00',
          special_instructions: '',
        },
        {
          id: 2,
          menu_item: 2,
          variant: null,
          menu_item_name: 'Biryani',
          menu_item_image: 'https://example.com/biryani.jpg',
          variant_name: '',
          quantity: 3,
          unit_price: '100.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '300.00',
          special_instructions: '',
        },
      ],
    });

    expect(getPrimaryOrderItem(order)?.menu_item_name).toBe('Biryani');
    expect(getPrimaryOrderImage(order)).toBe('https://example.com/biryani.jpg');
    expect(getExtraItemCount(order)).toBe(1);
  });

  it('formats order card heading with first two items and overflow label', () => {
    const order = baseOrder({
      items: [
        {
          id: 1,
          menu_item: 1,
          variant: null,
          menu_item_name: 'Margherita',
          variant_name: '',
          quantity: 3,
          unit_price: '100.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '300.00',
          special_instructions: '',
        },
        {
          id: 2,
          menu_item: 2,
          variant: null,
          menu_item_name: 'Garlic Bread',
          variant_name: '',
          quantity: 1,
          unit_price: '50.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '50.00',
          special_instructions: '',
        },
        {
          id: 3,
          menu_item: 3,
          variant: null,
          menu_item_name: 'Brownie',
          variant_name: '',
          quantity: 2,
          unit_price: '80.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '160.00',
          special_instructions: '',
        },
        {
          id: 4,
          menu_item: 4,
          variant: null,
          menu_item_name: 'Coke',
          variant_name: '',
          quantity: 1,
          unit_price: '40.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '40.00',
          special_instructions: '',
        },
      ],
    });

    expect(formatOrderItemsHeading(order)).toBe('3x Margherita, 1x Garlic Bread, +2 more');
  });

  it('falls back to restaurant logo when item images are missing', () => {
    const order = baseOrder({
      restaurant_logo: 'https://example.com/logo.png',
      items: [
        {
          id: 1,
          menu_item: 1,
          variant: null,
          menu_item_name: 'Biryani',
          variant_name: '',
          quantity: 1,
          unit_price: '100.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '100.00',
          special_instructions: '',
        },
      ],
    });

    expect(getPrimaryOrderImage(order)).toBe('https://example.com/logo.png');
  });

  it('maps delivery progress to the on-the-way step', () => {
    const steps = getOrderProgressSteps('delivery');
    expect(orderProgressStepIndex('out_for_delivery', steps)).toBe(4);
    expect(orderProgressStepIndex('ready', steps)).toBe(3);
  });
});
