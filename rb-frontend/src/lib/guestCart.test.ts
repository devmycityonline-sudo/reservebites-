import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { MAX_ITEM_QUANTITY } from '@/lib/constants';
import {
  addGuestCartItem,
  clearGuestCart,
  guestCartPayloadsForServerSync,
  loadGuestCart,
  updateGuestCartQuantity,
  type GuestCartStore,
} from '@/lib/guestCart';

vi.mock('sonner', () => ({
  toast: {
    warning: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  },
}));

function createStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

const restaurantMeta = {
  id: 1,
  name: 'Test Kitchen',
  slug: 'test-kitchen',
  logo: null as string | null,
};

/** Mirrors CartContext login sync: clamp guest lines, toast if needed, POST to cart API. */
async function syncGuestCartOnLogin(
  store: GuestCartStore,
  addItem: (payload: unknown) => Promise<void>,
) {
  const { payloads, clamped } = guestCartPayloadsForServerSync(store);
  if (clamped) {
    toast.warning(
      `Some item quantities were adjusted to the maximum of ${MAX_ITEM_QUANTITY}.`,
    );
  }
  for (const payload of payloads) {
    await addItem(payload);
  }
  clearGuestCart();
}

describe('guest cart quantity clamp', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
    vi.clearAllMocks();
  });

  it('clamps add and increment to MAX_ITEM_QUANTITY', () => {
    addGuestCartItem(
      {
        menu_item_id: 10,
        branch_id: 5,
        quantity: 50,
        service_type: 'takeaway',
      },
      {
        menu_item_name: 'Burger',
        unit_price: '100.00',
        restaurant: restaurantMeta,
      },
    );
    expect(loadGuestCart()?.items[0]?.payload.quantity).toBe(MAX_ITEM_QUANTITY);

    updateGuestCartQuantity(loadGuestCart()!.items[0]!.localId, 99);
    expect(loadGuestCart()?.items[0]?.payload.quantity).toBe(MAX_ITEM_QUANTITY);
  });

  it('test_guest_cart_sync_clamps_qty_over_20', async () => {
    const store: GuestCartStore = {
      branch_id: 5,
      service_type: 'takeaway',
      restaurant: restaurantMeta,
      items: [
        {
          localId: -1,
          payload: {
            menu_item_id: 10,
            branch_id: 5,
            quantity: 50,
            service_type: 'takeaway',
            selected_addons: [],
          },
          menu_item_name: 'Burger',
          menu_item_image: '',
          variant_name: null,
          unit_price: '100.00',
          addon_labels: [],
        },
      ],
    };

    const received: Array<{ quantity: number }> = [];
    const addItem = vi.fn(async (payload: { quantity: number }) => {
      received.push(payload);
    });

    await syncGuestCartOnLogin(store, addItem);

    expect(received).toHaveLength(1);
    expect(received[0]?.quantity).toBe(20);
    expect(toast.warning).toHaveBeenCalledWith(
      `Some item quantities were adjusted to the maximum of ${MAX_ITEM_QUANTITY}.`,
    );
    expect(loadGuestCart()).toBeNull();
  });
});
