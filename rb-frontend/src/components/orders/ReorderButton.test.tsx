import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';

const mockNavigate = vi.fn();
const mockAddItem = vi.fn();
const mockRefreshCart = vi.fn();
const mockEnsureCartBranch = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/components/cart/CartContext', () => ({
  useCartContext: () => ({
    addItem: mockAddItem,
    refreshCart: mockRefreshCart,
  }),
}));

vi.mock('@/hooks/useCartRestaurantGuard', () => ({
  useCartRestaurantGuard: () => ({
    ensureCartBranch: mockEnsureCartBranch,
    switchDialogOpen: false,
    switchDialogCurrentName: '',
    switchDialogTargetName: '',
    confirmSwitchRestaurant: vi.fn(),
    cancelSwitchRestaurant: vi.fn(),
  }),
}));

vi.mock('@/services/customerApi', () => ({
  publicApi: {
    getPublicBranchMenu: vi.fn(),
  },
}));

vi.mock('@/lib/reorderNotice', () => ({
  storeReorderSkippedNotice: vi.fn(),
  formatReorderSkippedMessage: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    message: vi.fn(),
  },
}));

import { toast } from 'sonner';
import { formatReorderSkippedMessage, storeReorderSkippedNotice } from '@/lib/reorderNotice';

import ReorderButton from '@/components/orders/ReorderButton';
import { publicApi } from '@/services/customerApi';
import type { TakeawayOrder } from '@/types/order';

const order: TakeawayOrder = {
  id: 42,
  order_number: 'RB-42',
  restaurant: 1,
  restaurant_name: 'Spice Hub',
  branch: 2,
  branch_name: 'Main',
  service_type: 'takeaway',
  status: 'completed',
  subtotal: '100',
  tax_amount: '5',
  discount_amount: '0',
  total_amount: '105',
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
      menu_item_name: 'Biryani',
      variant_name: '',
      quantity: 1,
      unit_price: '120',
      selected_addons: [],
      addons_total: '0',
      item_total: '120',
      special_instructions: '',
    },
  ],
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
};

describe('ReorderButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureCartBranch.mockResolvedValue(true);
    mockAddItem.mockResolvedValue(undefined);
    mockRefreshCart.mockResolvedValue(undefined);
    vi.mocked(formatReorderSkippedMessage).mockImplementation((notice) => {
      const unavailable = notice.skipped
        .filter((item) => item.reason === 'unavailable')
        .map((item) => item.name);
      const prefix =
        notice.added !== undefined && notice.total !== undefined && notice.total > 0
          ? `${notice.added} of ${notice.total} items added — `
          : '';
      if (unavailable.length === 1) {
        return `${prefix}${unavailable[0]} is no longer available`;
      }
      return 'skipped';
    });
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue({
      data: [
        {
          id: 1,
          name: 'Mains',
          slug: 'mains',
          description: '',
          image: '',
          sort_order: 0,
          items: [
            {
              id: 10,
              name: 'Biryani',
              slug: 'biryani',
              description: '',
              image: '',
              food_type: 'veg',
              base_price: '120',
              discount_percent: '0',
              discounted_price: '120',
              is_available: true,
              is_featured: false,
              prep_time_minutes: 10,
              calories: null,
              tags: [],
              variants: [],
              addon_groups: [],
            },
          ],
        },
      ],
    } as never);
  });

  it('navigates to cart after a successful reorder', async () => {
    render(
      <MemoryRouter>
        <ReorderButton order={order} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reorder/i }));

    await waitFor(() => {
      expect(mockAddItem).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/cart');
      expect(toast.success).toHaveBeenCalled();
    });
  });

  it('stores skipped notice for partial reorders', async () => {
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue({
      data: [
        {
          id: 1,
          name: 'Mains',
          slug: 'mains',
          description: '',
          image: '',
          sort_order: 0,
          items: [
            {
              id: 10,
              name: 'Biryani',
              slug: 'biryani',
              description: '',
              image: '',
              food_type: 'veg',
              base_price: '120',
              discount_percent: '0',
              discounted_price: '120',
              is_available: true,
              is_featured: false,
              prep_time_minutes: 10,
              calories: null,
              tags: [],
              variants: [],
              addon_groups: [],
            },
            {
              id: 11,
              name: 'Garlic Naan',
              slug: 'garlic-naan',
              description: '',
              image: '',
              food_type: 'veg',
              base_price: '80',
              discount_percent: '0',
              discounted_price: '80',
              is_available: false,
              is_featured: false,
              prep_time_minutes: 10,
              calories: null,
              tags: [],
              variants: [],
              addon_groups: [],
            },
          ],
        },
      ],
    } as never);

    const twoItemOrder: TakeawayOrder = {
      ...order,
      items: [
        order.items[0],
        {
          id: 2,
          menu_item: 11,
          variant: null,
          menu_item_name: 'Garlic Naan',
          variant_name: '',
          quantity: 1,
          unit_price: '80',
          selected_addons: [],
          addons_total: '0',
          item_total: '80',
          special_instructions: '',
        },
      ],
    };

    render(
      <MemoryRouter>
        <ReorderButton order={twoItemOrder} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reorder/i }));

    await waitFor(() => {
      expect(storeReorderSkippedNotice).toHaveBeenCalledWith({
        skipped: [{ name: 'Garlic Naan', reason: 'unavailable' }],
        added: 1,
        total: 2,
      });
      expect(toast.message).toHaveBeenCalledWith(
        '1 of 2 items added — Garlic Naan is no longer available',
      );
      expect(mockNavigate).toHaveBeenCalledWith('/cart');
    });
  });

  it('does not reorder when cart belongs to another branch and user declines switch', async () => {
    mockEnsureCartBranch.mockResolvedValue(false);

    render(
      <MemoryRouter>
        <ReorderButton order={order} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reorder/i }));

    await waitFor(() => {
      expect(mockEnsureCartBranch).toHaveBeenCalledWith({
        branchId: 2,
        restaurantName: 'Spice Hub',
      });
    });
    expect(mockAddItem).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows a clear message when the branch menu is unavailable', async () => {
    vi.mocked(publicApi.getPublicBranchMenu).mockRejectedValue(
      new AxiosError('Not found', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 404,
        data: { detail: 'Not found.' },
        statusText: 'Not Found',
        headers: {},
        config: {} as never,
      }),
    );

    render(
      <MemoryRouter>
        <ReorderButton order={order} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reorder/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'This restaurant is no longer accepting orders at this location.',
      );
    });
    expect(mockAddItem).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows empty-state message when every item is unavailable', async () => {
    vi.mocked(publicApi.getPublicBranchMenu).mockResolvedValue({
      data: [
        {
          id: 1,
          name: 'Mains',
          slug: 'mains',
          description: '',
          image: '',
          sort_order: 0,
          items: [
            {
              id: 10,
              name: 'Biryani',
              slug: 'biryani',
              description: '',
              image: '',
              food_type: 'veg',
              base_price: '120',
              discount_percent: '0',
              discounted_price: '120',
              is_available: false,
              is_featured: false,
              prep_time_minutes: 10,
              calories: null,
              tags: [],
              variants: [],
              addon_groups: [],
            },
          ],
        },
      ],
    } as never);

    render(
      <MemoryRouter>
        <ReorderButton order={order} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /reorder/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Biryani is no longer available');
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockAddItem).not.toHaveBeenCalled();
  });
});
