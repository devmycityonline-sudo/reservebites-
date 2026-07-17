import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { cartApi } from '@/services/customerApi';
import { getAccessToken, isAdminPath } from '@/lib/auth';
import { isKioskRoute } from '@/lib/kioskAuth';
import { offerApi, getOfferValidateErrorMessage } from '@/services/offerService';
import { toApiServiceType } from '@/types/offer';
import { useAuth } from '@/context/AuthContext';
import type { AddToCartPayload, CartAPI, CartItemAPI } from '@/types/customer';
import type { Offer } from '@/types/offer';
import {
  addGuestCartItem,
  clearGuestCart,
  guestCartToApi,
  loadGuestCart,
  removeGuestCartItem,
  updateGuestCartQuantity,
  type AddToCartDisplayMeta,
} from '@/lib/guestCart';

export type OrderMode = 'delivery' | 'dine_in' | 'takeaway' | 'drive_through' | null;

export interface AppliedOfferState {
  restaurantId: number;
  code: string;
  offer: Offer;
  discountAmount: number;
  freeDelivery: boolean;
}

const OFFER_STORAGE_KEY = 'rb_applied_offer';

function loadStoredOffer(): AppliedOfferState | null {
  try {
    const raw = localStorage.getItem(OFFER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppliedOfferState;
  } catch {
    return null;
  }
}

function storeOffer(state: AppliedOfferState | null) {
  if (!state) {
    localStorage.removeItem(OFFER_STORAGE_KEY);
    return;
  }
  localStorage.setItem(OFFER_STORAGE_KEY, JSON.stringify(state));
}

interface CartContextValue {
  cart: CartAPI | null;
  items: CartItemAPI[];
  totalItems: number;
  totalPrice: number;
  mode: OrderMode;
  restaurantId: number | null;
  restaurantName: string | null;
  restaurantSlug: string | null;
  loading: boolean;
  appliedOffer: AppliedOfferState | null;
  addItem: (payload: AddToCartPayload, meta: AddToCartDisplayMeta) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  updateQuantity: (itemId: number, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  setMode: (mode: OrderMode) => void;
  refreshCart: () => Promise<void>;
  applyOffer: (code: string) => Promise<{ ok: boolean; error?: string }>;
  clearAppliedOffer: () => void;
  getOrderTotals: () => {
    subtotal: number;
    deliveryFee: number;
    taxAmount: number;
    discount: number;
    total: number;
    freeDelivery: boolean;
  };
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const onKioskRoute = isKioskRoute(pathname);
  const onAdminRoute = isAdminPath(pathname);
  const { user } = useAuth();
  const [cart, setCart] = useState<CartAPI | null>(null);
  const [mode, setMode] = useState<OrderMode>(null);
  const [loading, setLoading] = useState(false);
  const [appliedOffer, setAppliedOffer] = useState<AppliedOfferState | null>(() => loadStoredOffer());

  // Path-scoped token must exist — e.g. owner session on /table/... has `user` but no customer JWT.
  const canUseServerCart = Boolean(user && getAccessToken());

  const loadGuestIntoState = useCallback(() => {
    const guest = loadGuestCart();
    setCart(guest ? guestCartToApi(guest) : null);
    if (guest) setMode(guest.service_type as OrderMode);
  }, []);

  const fetchCart = useCallback(async () => {
    if (onKioskRoute || onAdminRoute) {
      setCart(null);
      setMode(null);
      return;
    }
    if (!canUseServerCart) {
      loadGuestIntoState();
      return;
    }
    try {
      setLoading(true);
      const guest = loadGuestCart();
      if (guest?.items.length) {
        for (const line of guest.items) {
          await cartApi.addItem(line.payload);
        }
        clearGuestCart();
      }
      const res = await cartApi.get();
      setCart(res.data);
      if (res.data.service_type) {
        setMode(res.data.service_type as OrderMode);
      }
    } catch {
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [canUseServerCart, loadGuestIntoState, onKioskRoute, onAdminRoute]);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const clearAppliedOffer = useCallback(() => {
    setAppliedOffer(null);
    storeOffer(null);
  }, []);

  const restaurantId = cart?.restaurant?.id ?? null;

  useEffect(() => {
    if (!appliedOffer || !restaurantId) return;
    if (appliedOffer.restaurantId !== restaurantId) {
      clearAppliedOffer();
    }
  }, [appliedOffer, restaurantId, clearAppliedOffer]);

  const validateAndSetOffer = useCallback(
    async (code: string, currentCart: CartAPI): Promise<{ ok: boolean; error?: string }> => {
      if (!currentCart.restaurant?.id) {
        return { ok: false, error: 'Restaurant not found for this cart' };
      }
      const subtotal = parseFloat(currentCart.subtotal ?? '0');
      const cartItems = currentCart.items ?? [];
      const serviceType = toApiServiceType(currentCart.service_type ?? mode ?? undefined);
      try {
        const res = await offerApi.validate(code.trim(), {
          restaurantId: currentCart.restaurant.id,
          branchId: currentCart.branch ?? undefined,
          orderAmount: subtotal,
          deliveryFee: parseFloat(currentCart.delivery_fee ?? '0'),
          menuItemIds: cartItems.map((item) => item.menu_item),
          categoryIds: cartItems.map((item) => item.menu_category).filter(Boolean) as number[],
          serviceType,
        });
        if (!res.data.valid) {
          return { ok: false, error: getOfferValidateErrorMessage(res.data) };
        }
        const next: AppliedOfferState = {
          restaurantId: currentCart.restaurant.id,
          code: code.trim().toUpperCase(),
          offer: res.data.offer as Offer,
          discountAmount: Number(res.data.discount_amount) || 0,
          freeDelivery: Boolean(res.data.free_delivery),
        };
        setAppliedOffer(next);
        storeOffer(next);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to validate coupon' };
      }
    },
    [mode],
  );

  const applyOffer = useCallback(
    async (code: string) => {
      if (!cart) return { ok: false, error: 'Cart is empty' };
      return validateAndSetOffer(code, cart);
    },
    [cart, validateAndSetOffer],
  );

  useEffect(() => {
    if (!appliedOffer || !cart?.restaurant?.id || cart.items.length === 0) return;
    void validateAndSetOffer(appliedOffer.code, cart).then((result) => {
      if (!result.ok) {
        clearAppliedOffer();
      }
    });
  }, [cart?.subtotal, cart?.items?.length, cart?.restaurant?.id, cart?.service_type, mode]);

  const getOrderTotals = useCallback(() => {
    const subtotal = parseFloat(cart?.subtotal ?? '0');
    const baseDeliveryFee = parseFloat(cart?.delivery_fee ?? '0');
    const taxAmount = parseFloat(cart?.tax_amount ?? '0');
    const discount = appliedOffer?.discountAmount ?? 0;
    const freeDelivery = appliedOffer?.freeDelivery ?? false;
    const deliveryFee = freeDelivery ? 0 : baseDeliveryFee;
    const total = Math.max(0, subtotal + deliveryFee + taxAmount - discount);
    return { subtotal, deliveryFee, taxAmount, discount, total, freeDelivery };
  }, [cart, appliedOffer]);

  const addItem = async (payload: AddToCartPayload, meta: AddToCartDisplayMeta) => {
    setLoading(true);
    try {
      if (!canUseServerCart) {
        const store = addGuestCartItem(payload, meta);
        setCart(guestCartToApi(store));
        setMode(payload.service_type as OrderMode);
        return;
      }
      const res = await cartApi.addItem(payload);
      setCart(res.data);
      setMode(payload.service_type as OrderMode);
    } finally {
      setLoading(false);
    }
  };

  const removeItem = async (itemId: number) => {
    if (!canUseServerCart) {
      const store = removeGuestCartItem(itemId);
      setCart(store ? guestCartToApi(store) : null);
      if (!store) {
        setMode(null);
        clearAppliedOffer();
      }
      return;
    }
    const res = await cartApi.removeItem(itemId);
    setCart(res.data);
    if (!res.data.items?.length) {
      clearAppliedOffer();
    }
  };

  const updateQuantity = async (itemId: number, quantity: number) => {
    if (!canUseServerCart) {
      const store = updateGuestCartQuantity(itemId, quantity);
      setCart(store ? guestCartToApi(store) : null);
      if (!store) {
        setMode(null);
        clearAppliedOffer();
      }
      return;
    }
    if (quantity <= 0) {
      await removeItem(itemId);
      return;
    }
    const res = await cartApi.updateItem(itemId, quantity);
    setCart(res.data);
  };

  const clearCart = async () => {
    if (canUseServerCart) {
      await cartApi.clear();
    } else {
      clearGuestCart();
    }
    setCart(null);
    setMode(null);
    clearAppliedOffer();
  };

  const items = cart?.items ?? [];
  const totalItems = cart?.item_count ?? 0;
  const totalPrice = getOrderTotals().total;
  const restaurantName = cart?.restaurant?.name ?? null;
  const restaurantSlug = cart?.restaurant?.slug ?? null;

  return (
    <CartContext.Provider
      value={{
        cart,
        items,
        totalItems,
        totalPrice,
        mode,
        restaurantId,
        restaurantName,
        restaurantSlug,
        loading,
        appliedOffer,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        setMode,
        refreshCart: fetchCart,
        applyOffer,
        clearAppliedOffer,
        getOrderTotals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}

export const useCartContext = useCart;
