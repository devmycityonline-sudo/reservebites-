import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    message: vi.fn(),
  },
}));

import { toast } from 'sonner';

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
      unit_price: '100',
      selected_addons: [],
      addons_total: '0',
      item_total: '100',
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
    });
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
      expect(toast.error).toHaveBeenCalledWith(
        'None of the items from this order are currently available',
      );
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockAddItem).not.toHaveBeenCalled();
  });
});
