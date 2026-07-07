import { describe, expect, it } from 'vitest';

import { buildReorderPlan, orderServiceTypeToCart } from '@/lib/reorderFromOrder';
import type { APIMenuItem, MenuCategory } from '@/types/customer';
import type { TakeawayOrder } from '@/types/order';

const menuItem = (overrides: Partial<APIMenuItem> = {}): APIMenuItem => ({
  id: 10,
  name: 'Margherita Pizza',
  slug: 'margherita',
  description: '',
  image: '',
  food_type: 'veg',
  base_price: '250.00',
  discount_percent: '0',
  discounted_price: '220.00',
  is_available: true,
  is_featured: false,
  prep_time_minutes: 15,
  calories: null,
  tags: [],
  variants: [],
  addon_groups: [],
  ...overrides,
});

const categories = (items: APIMenuItem[]): MenuCategory[] => [
  {
    id: 1,
    name: 'Mains',
    slug: 'mains',
    description: '',
    image: '',
    sort_order: 0,
    items,
  },
];

const baseOrder = (overrides: Partial<TakeawayOrder> = {}): TakeawayOrder =>
  ({
    id: 99,
    order_number: 'RB-9001',
    restaurant: 5,
    restaurant_name: 'Spice Hub',
    branch: 3,
    branch_name: 'Main',
    service_type: 'takeaway',
    status: 'completed',
    subtotal: '220.00',
    tax_amount: '11.00',
    discount_amount: '0.00',
    total_amount: '231.00',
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
    items: [
      {
        id: 1,
        menu_item: 10,
        variant: null,
        menu_item_name: 'Margherita Pizza',
        variant_name: '',
        quantity: 2,
        unit_price: '180.00',
        selected_addons: [],
        addons_total: '0.00',
        item_total: '360.00',
        special_instructions: 'Extra crisp',
      },
    ],
    created_at: '2026-01-01T12:00:00Z',
    updated_at: '2026-01-01T12:00:00Z',
    ...overrides,
  }) as TakeawayOrder;

describe('buildReorderPlan', () => {
  it('creates cart lines with current menu prices and original service type', () => {
    const order = baseOrder({ service_type: 'delivery' });
    const plan = buildReorderPlan(order, categories([menuItem()]));

    expect(plan.skipped).toHaveLength(0);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].payload).toMatchObject({
      branch_id: 3,
      menu_item_id: 10,
      quantity: 2,
      service_type: 'delivery',
      special_instructions: 'Extra crisp',
    });
    expect(plan.lines[0].meta.unit_price).toBe('220.00');
    expect(plan.lines[0].meta.unit_price).not.toBe(order.items[0].unit_price);
  });

  it('skips unavailable items and keeps available ones', () => {
    const order = baseOrder({
      items: [
        {
          id: 1,
          menu_item: 10,
          variant: null,
          menu_item_name: 'Margherita Pizza',
          variant_name: '',
          quantity: 1,
          unit_price: '180.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '180.00',
          special_instructions: '',
        },
        {
          id: 2,
          menu_item: 11,
          variant: null,
          menu_item_name: 'Garlic Bread',
          variant_name: '',
          quantity: 1,
          unit_price: '90.00',
          selected_addons: [],
          addons_total: '0.00',
          item_total: '90.00',
          special_instructions: '',
        },
      ],
    });

    const plan = buildReorderPlan(
      order,
      categories([
        menuItem(),
        menuItem({ id: 11, name: 'Garlic Bread', is_available: false }),
      ]),
    );

    expect(plan.lines).toHaveLength(1);
    expect(plan.skipped).toEqual([{ name: 'Garlic Bread' }]);
  });

  it('returns no lines when every item is unavailable', () => {
    const order = baseOrder();
    const plan = buildReorderPlan(order, categories([menuItem({ is_available: false })]));

    expect(plan.lines).toHaveLength(0);
    expect(plan.skipped).toHaveLength(1);
  });

  it('maps service types for cart without locking behavior', () => {
    expect(orderServiceTypeToCart('dine_in')).toBe('dine_in');
    expect(orderServiceTypeToCart('drive_through')).toBe('drive_through');
  });
});

describe('formatReorderSkippedMessage', () => {
  it('formats singular and plural skipped messages', async () => {
    const { formatReorderSkippedMessage } = await import('@/lib/reorderNotice');
    expect(
      formatReorderSkippedMessage({ count: 1, names: ['Garlic Bread'] }),
    ).toContain('1 item from this order is no longer available');
    expect(
      formatReorderSkippedMessage({ count: 2, names: ['A', 'B'] }),
    ).toContain('2 items from this order are no longer available');
  });
});
