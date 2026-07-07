import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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

vi.mock('@/hooks/useOrderStatusLiveUpdates', () => ({
  useOrderStatusLiveUpdates: () => ({ pollIntervalMs: 30_000 }),
}));

vi.mock('@/services/ordersApi', () => ({
  ordersApi: {
    myOrders: vi.fn(),
    cancelMyOrder: vi.fn(),
  },
}));

import OrderHistory from '@/pages/OrderHistory';
import { ordersApi } from '@/services/ordersApi';
import type { TakeawayOrder } from '@/types/order';

const baseOrder = (overrides: Partial<TakeawayOrder> = {}): TakeawayOrder => ({
  id: 1,
  order_number: 'RB-1001',
  restaurant: 1,
  restaurant_name: 'Spice Hub',
  branch: 1,
  branch_name: 'Main',
  service_type: 'takeaway',
  status: 'completed',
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
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
  has_review: false,
  ...overrides,
});

describe('OrderHistory review trigger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ordersApi.myOrders).mockResolvedValue({
      results: [baseOrder()],
      count: 1,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });
  });

  it('shows Rate order for completed unreviewed orders', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <OrderHistory />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('button', { name: /rate order/i })).toBeInTheDocument();
  });

  it('hides Rate order for pending orders', async () => {
    vi.mocked(ordersApi.myOrders).mockResolvedValue({
      results: [{ ...baseOrder(), status: 'pending' }],
      count: 1,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <OrderHistory />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText('Spice Hub');
    expect(screen.queryByRole('button', { name: /rate order/i })).not.toBeInTheDocument();
  });

  it('shows Reviewed badge when has_review is true', async () => {
    vi.mocked(ordersApi.myOrders).mockResolvedValue({
      results: [{ ...baseOrder(), has_review: true, review_rating: 5 }],
      count: 1,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <OrderHistory />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('button', { name: /reviewed/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^rate order$/i })).not.toBeInTheDocument();
  });

  it('filters orders with tabs', async () => {
    vi.mocked(ordersApi.myOrders).mockResolvedValue({
      results: [
        baseOrder({ id: 1, restaurant_name: 'Active Place', status: 'preparing' }),
        baseOrder({ id: 2, restaurant_name: 'Done Place', status: 'completed' }),
      ],
      count: 2,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <OrderHistory />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Active Place')).toBeInTheDocument();
    expect(screen.getByText('Done Place')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /active/i }));
    expect(screen.getByText('Active Place')).toBeInTheDocument();
    expect(screen.queryByText('Done Place')).not.toBeInTheDocument();
  });
});
