import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/components/layout/AppLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/orders/OrderReviewDialog', () => ({
  default: () => null,
}));

vi.mock('@/components/orders/ReorderButton', () => ({
  default: () => null,
}));

vi.mock('@/services/ordersApi', () => ({
  ordersApi: {
    myOrderDetail: vi.fn(),
    cancelMyOrder: vi.fn(),
  },
}));

import OrderDetail from '@/pages/OrderDetail';
import { ordersApi } from '@/services/ordersApi';
import type { TakeawayOrder } from '@/types/order';

const completedOrder: TakeawayOrder = {
  id: 42,
  order_number: 'RB-2042',
  restaurant: 1,
  restaurant_name: 'Curry Lane',
  branch: 1,
  branch_name: 'Downtown',
  service_type: 'delivery',
  status: 'delivered',
  subtotal: '200.00',
  tax_amount: '10.00',
  discount_amount: '0.00',
  delivery_fee: '20.00',
  total_amount: '230.00',
  payment_status: 'paid',
  payment_method: 'card',
  special_instructions: '',
  cancelled_reason: '',
  scheduled_pickup_time: null,
  estimated_ready_at: null,
  picked_up_at: null,
  cancelled_at: null,
  version: 2,
  customer_name: 'Guest',
  customer_phone: '9999999999',
  items: [
    {
      id: 1,
      menu_item: 1,
      variant: null,
      menu_item_name: 'Thali',
      variant_name: '',
      quantity: 1,
      unit_price: '200.00',
      selected_addons: [],
      addons_total: '0.00',
      item_total: '200.00',
      special_instructions: '',
    },
  ],
  created_at: '2026-01-02T12:00:00Z',
  updated_at: '2026-01-02T13:00:00Z',
  has_review: false,
};

describe('OrderDetail review trigger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ordersApi.myOrderDetail).mockResolvedValue(completedOrder);
  });

  it('shows Rate order for delivered unreviewed orders', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/orders/42']}>
          <Routes>
            <Route path="/orders/:id" element={<OrderDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const rateButtons = await screen.findAllByRole('button', { name: /rate order/i });
    expect(rateButtons.length).toBeGreaterThan(0);
  });

  it('shows Reviewed badge when order already has a review', async () => {
    vi.mocked(ordersApi.myOrderDetail).mockResolvedValue({
      ...completedOrder,
      has_review: true,
      review_rating: 4,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/orders/42']}>
          <Routes>
            <Route path="/orders/:id" element={<OrderDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('button', { name: /reviewed/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^rate order$/i })).not.toBeInTheDocument();
  });
});
