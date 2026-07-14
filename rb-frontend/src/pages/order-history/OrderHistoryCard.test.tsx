import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/components/orders/ReorderButton', () => ({
  default: () => null,
}));

import OrderHistoryCard from './OrderHistoryCard';
import type { TakeawayOrder } from '@/types/order';

const order: TakeawayOrder = {
  id: 42,
  order_number: 'RB-2607-0001',
  restaurant: 1,
  restaurant_name: 'Spice Garden',
  restaurant_logo: null,
  branch: 1,
  branch_name: 'Main',
  service_type: 'delivery',
  status: 'preparing',
  subtotal: '450.00',
  tax_amount: '20.00',
  discount_amount: '0.00',
  total_amount: '470.00',
  payment_status: 'paid',
  payment_method: 'upi',
  special_instructions: '',
  cancelled_reason: '',
  scheduled_pickup_time: null,
  estimated_ready_at: '2026-07-07T13:00:00Z',
  picked_up_at: null,
  cancelled_at: null,
  version: 1,
  customer_name: 'Khushbu',
  customer_phone: '9999999999',
  items: [
    {
      id: 1,
      menu_item: 1,
      variant: null,
      menu_item_name: 'Paneer Tikka',
      menu_item_image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d',
      variant_name: '',
      quantity: 2,
      unit_price: '200.00',
      selected_addons: [],
      addons_total: '0.00',
      item_total: '400.00',
      special_instructions: '',
    },
    {
      id: 2,
      menu_item: 2,
      variant: null,
      menu_item_name: 'Garlic Naan',
      menu_item_image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836',
      variant_name: '',
      quantity: 1,
      unit_price: '50.00',
      selected_addons: [],
      addons_total: '0.00',
      item_total: '50.00',
      special_instructions: '',
    },
  ],
  created_at: '2026-07-07T12:00:00Z',
  updated_at: '2026-07-07T12:10:00Z',
};

describe('OrderHistoryCard', () => {
  it('renders food imagery, status message, and extra item badge', () => {
    render(
      <MemoryRouter>
        <OrderHistoryCard
          order={order}
          onSupport={vi.fn()}
          onReviewed={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '2x Paneer Tikka, 1x Garlic Naan' })).toBeInTheDocument();
    expect(screen.getByText('Spice Garden')).toBeInTheDocument();
    expect(screen.getByText(/your food is being prepared for delivery/i)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /order progress/i })).not.toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
    expect(screen.getByAltText('Paneer Tikka')).toHaveAttribute(
      'src',
      'https://images.unsplash.com/photo-1546833999-b9f581a1996d',
    );
    expect(screen.getByRole('link', { name: /track order/i })).toBeInTheDocument();
  });
});
