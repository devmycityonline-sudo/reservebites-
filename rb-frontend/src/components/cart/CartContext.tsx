import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cartApi } from '@/services/customerApi';
import { useAuth } from '@/context/AuthContext';
import type { AddToCartPayload, CartAPI, CartItemAPI } from '@/types/customer';

export type OrderMode = 'delivery' | 'dine_in' | 'takeaway' | 'drive_through' | null;

interface CartContextValue {
  cart: CartAPI | null;
  items: CartItemAPI[];
  totalItems: number;
  totalPrice: number;
  mode: OrderMode;
  restaurantId: number | null;
  restaurantName: string | null;
  loading: boolean;
  addItem: (payload: AddToCartPayload) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  updateQuantity: (itemId: number, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  setMode: (mode: OrderMode) => void;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<CartAPI | null>(null);
  const [mode, setMode] = useState<OrderMode>(null);
  const [loading, setLoading] = useState(false);

  const fetchCart = useCallback(async () => {
    if (!user) {
      setCart(null);
      return;
    }
    try {
      setLoading(true);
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
  }, [user]);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const addItem = async (payload: AddToCartPayload) => {
    setLoading(true);
    try {
      const res = await cartApi.addItem(payload);
      setCart(res.data);
      setMode(payload.service_type as OrderMode);
    } finally {
      setLoading(false);
    }
  };

  const removeItem = async (itemId: number) => {
    const res = await cartApi.removeItem(itemId);
    setCart(res.data);
  };

  const updateQuantity = async (itemId: number, quantity: number) => {
    if (quantity <= 0) {
      await removeItem(itemId);
      return;
    }
    const res = await cartApi.updateItem(itemId, quantity);
    setCart(res.data);
  };

  const clearCart = async () => {
    await cartApi.clear();
    setCart(null);
    setMode(null);
  };

  const items = cart?.items ?? [];
  const totalItems = cart?.item_count ?? 0;
  const totalPrice = parseFloat(cart?.total_amount ?? '0');
  const restaurantId = cart?.restaurant?.id ?? null;
  const restaurantName = cart?.restaurant?.name ?? null;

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
        loading,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        setMode,
        refreshCart: fetchCart,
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
