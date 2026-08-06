import type { AddToCartPayload, CartAPI, CartItemAPI } from '@/types/customer';
import { MAX_ITEM_QUANTITY } from '@/lib/constants';

const GUEST_CART_KEY = 'rb_guest_cart';
// Fallback until guest cart resolves branch-specific fee from API
const DEFAULT_DELIVERY_FEE = 40;

export type GuestCartLine = {
  localId: number;
  payload: AddToCartPayload;
  menu_item_name: string;
  menu_item_image: string;
  menu_category?: number;
  variant_name: string | null;
  unit_price: string;
  addon_labels: string[];
};

export type GuestCartStore = {
  branch_id: number;
  service_type: AddToCartPayload['service_type'];
  restaurant: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
  };
  items: GuestCartLine[];
};

export type AddToCartDisplayMeta = {
  menu_item_name: string;
  menu_item_image?: string;
  menu_category?: number;
  variant_name?: string | null;
  unit_price: string;
  addon_labels?: string[];
  restaurant: {
    id: number;
    name: string;
    slug: string;
    logo?: string | null;
  };
};

export type GuestTaxOverlay = {
  tax_amount: string;
  total_amount: string;
  delivery_fee?: string;
  packaging_fee?: string;
  platform_fee?: string;
  tax_unavailable?: boolean;
  tax_error?: string | null;
  /** True until /api/tax/preview/ returns (never show flat 5% as exact). */
  tax_pending?: boolean;
};

function nextLocalId(items: GuestCartLine[]) {
  const min = items.reduce((m, item) => Math.min(m, item.localId), 0);
  return min <= 0 ? min - 1 : -1;
}

function lineTotal(line: GuestCartLine) {
  const unit = parseFloat(line.unit_price) || 0;
  return (unit * line.payload.quantity).toFixed(2);
}

function computeSubtotal(items: GuestCartLine[]) {
  return items.reduce((sum, line) => sum + parseFloat(lineTotal(line)), 0);
}

/** Local totals without inventing GST — tax filled by taxPreviewApi overlay. */
function computeTotals(
  items: GuestCartLine[],
  serviceType: AddToCartPayload['service_type'],
  taxOverlay?: GuestTaxOverlay | null,
) {
  const subtotal = computeSubtotal(items);
  const deliveryFee =
    taxOverlay?.delivery_fee != null
      ? parseFloat(taxOverlay.delivery_fee)
      : serviceType === 'delivery'
        ? DEFAULT_DELIVERY_FEE
        : 0;
  const taxAmount = taxOverlay ? parseFloat(taxOverlay.tax_amount || '0') : 0;
  const packagingFee = taxOverlay?.packaging_fee != null ? parseFloat(taxOverlay.packaging_fee) : 0;
  const platformFee = taxOverlay?.platform_fee != null ? parseFloat(taxOverlay.platform_fee) : 0;
  const total =
    taxOverlay?.total_amount != null
      ? parseFloat(taxOverlay.total_amount)
      : subtotal + deliveryFee + packagingFee + platformFee + taxAmount;
  return {
    subtotal: subtotal.toFixed(2),
    delivery_fee: deliveryFee.toFixed(2),
    packaging_fee: packagingFee.toFixed(2),
    platform_fee: platformFee.toFixed(2),
    tax_amount: taxAmount.toFixed(2),
    total_amount: total.toFixed(2),
    tax_unavailable: taxOverlay?.tax_unavailable ?? false,
    tax_error: taxOverlay?.tax_error ?? null,
    tax_pending: taxOverlay?.tax_pending ?? !taxOverlay,
  };
}

function toCartItem(line: GuestCartLine): CartItemAPI {
  return {
    id: line.localId,
    menu_item: line.payload.menu_item_id,
    menu_item_name: line.menu_item_name,
    menu_item_image: line.menu_item_image,
    menu_category: line.menu_category,
    variant: line.payload.variant_id ?? null,
    variant_name: line.variant_name,
    quantity: line.payload.quantity,
    selected_addons: line.payload.selected_addons ?? [],
    addon_labels: line.addon_labels,
    special_instructions: line.payload.special_instructions ?? '',
    unit_price: line.unit_price,
    item_total: lineTotal(line),
  };
}

export function guestCartToApi(
  store: GuestCartStore,
  taxOverlay?: GuestTaxOverlay | null,
): CartAPI {
  const totals = computeTotals(store.items, store.service_type, taxOverlay);
  return {
    id: 0,
    branch: store.branch_id,
    service_type: store.service_type,
    restaurant: store.restaurant,
    items: store.items.map(toCartItem),
    item_count: store.items.length,
    subtotal: totals.subtotal,
    delivery_fee: totals.delivery_fee,
    packaging_fee: totals.packaging_fee,
    platform_fee: totals.platform_fee,
    tax_amount: totals.tax_amount,
    total_amount: totals.total_amount,
    tax_unavailable: totals.tax_unavailable,
    tax_error: totals.tax_error,
    tax_pending: totals.tax_pending,
    updated_at: new Date().toISOString(),
  };
}

export function guestCartPreviewItems(store: GuestCartStore) {
  return store.items.map((line) => ({
    menu_item_id: line.payload.menu_item_id,
    variant_id: line.payload.variant_id ?? null,
    quantity: line.payload.quantity,
    addon_ids: line.payload.selected_addons ?? [],
  }));
}

export function loadGuestCart(): GuestCartStore | null {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestCartStore;
    if (!parsed?.items?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGuestCart(store: GuestCartStore | null) {
  if (!store || !store.items.length) {
    localStorage.removeItem(GUEST_CART_KEY);
    return;
  }
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(store));
}

export function clearGuestCart() {
  localStorage.removeItem(GUEST_CART_KEY);
}

/** Clamp a quantity into the backend-supported range [1, MAX_ITEM_QUANTITY]. */
export function clampCartItemQuantity(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return Math.min(MAX_ITEM_QUANTITY, Math.max(1, Math.floor(quantity)));
}

/**
 * Build add-item payloads for login sync, clamping any qty above MAX_ITEM_QUANTITY.
 * Does not mutate localStorage — caller clears guest cart after successful sync.
 */
export function guestCartPayloadsForServerSync(store: GuestCartStore): {
  payloads: AddToCartPayload[];
  clamped: boolean;
} {
  let clamped = false;
  const payloads = store.items.map((line) => {
    const original = line.payload.quantity;
    const quantity = clampCartItemQuantity(original);
    if (quantity > 0 && quantity !== original) {
      clamped = true;
    }
    return { ...line.payload, quantity: quantity || 1 };
  });
  return { payloads, clamped };
}

export function addGuestCartItem(payload: AddToCartPayload, meta: AddToCartDisplayMeta): GuestCartStore {
  const existing = loadGuestCart();
  const addonIds = [...(payload.selected_addons ?? [])].sort((a, b) => a - b);
  const incomingQty = clampCartItemQuantity(payload.quantity) || 1;

  if (existing && existing.branch_id !== payload.branch_id) {
    existing.items = [];
    existing.branch_id = payload.branch_id;
    existing.service_type = payload.service_type;
    existing.restaurant = meta.restaurant;
  }

  const store: GuestCartStore = existing ?? {
    branch_id: payload.branch_id,
    service_type: payload.service_type,
    restaurant: meta.restaurant,
    items: [],
  };

  store.service_type = payload.service_type;
  store.restaurant = meta.restaurant;

  const match = store.items.find((line) => {
    const lineAddons = [...(line.payload.selected_addons ?? [])].sort((a, b) => a - b);
    return (
      line.payload.menu_item_id === payload.menu_item_id &&
      (line.payload.variant_id ?? null) === (payload.variant_id ?? null) &&
      lineAddons.join(',') === addonIds.join(',')
    );
  });

  if (match) {
    match.payload.quantity = Math.min(
      MAX_ITEM_QUANTITY,
      match.payload.quantity + incomingQty,
    );
    if (payload.special_instructions) {
      match.payload.special_instructions = payload.special_instructions;
    }
  } else {
    store.items.push({
      localId: nextLocalId(store.items),
      payload: {
        ...payload,
        quantity: incomingQty,
        selected_addons: payload.selected_addons ?? [],
      },
      menu_item_name: meta.menu_item_name,
      menu_item_image: meta.menu_item_image ?? '',
      menu_category: meta.menu_category,
      variant_name: meta.variant_name ?? null,
      unit_price: meta.unit_price,
      addon_labels: meta.addon_labels ?? [],
    });
  }

  saveGuestCart(store);
  return store;
}

export function updateGuestCartQuantity(localId: number, quantity: number): GuestCartStore | null {
  const store = loadGuestCart();
  if (!store) return null;
  if (quantity <= 0) {
    store.items = store.items.filter((line) => line.localId !== localId);
  } else {
    const line = store.items.find((item) => item.localId === localId);
    if (!line) return store;
    line.payload.quantity = Math.min(MAX_ITEM_QUANTITY, quantity);
  }
  if (!store.items.length) {
    clearGuestCart();
    return null;
  }
  saveGuestCart(store);
  return store;
}

export function updateGuestCartInstructions(
  localId: number,
  specialInstructions: string,
): GuestCartStore | null {
  const store = loadGuestCart();
  if (!store) return null;
  const line = store.items.find((item) => item.localId === localId);
  if (!line) return store;
  line.payload.special_instructions = specialInstructions.slice(0, 500);
  saveGuestCart(store);
  return store;
}

export function removeGuestCartItem(localId: number): GuestCartStore | null {
  return updateGuestCartQuantity(localId, 0);
}
