import { createContext, useContext, useEffect, useState } from "react";
import type { MenuItem } from "@/data/mockData";

export type OrderMode = "delivery" | "takeaway" | "dine-in" | "drive-through" | null;

export interface CartItem {
  item: MenuItem;
  quantity: number;
  restaurantId: string;
  restaurantName: string;
}

interface StoredCart {
  items: CartItem[];
  mode: OrderMode;
  address: string | null;
  tableNumber: string | null;
  restaurantId: string | null;
  restaurantName: string | null;
  updatedAt: string;
}

interface CartContextValue {
  items: CartItem[];
  mode: OrderMode;
  address: string | null;
  tableNumber: string | null;
  restaurantId: string | null;
  restaurantName: string | null;
  addItem: (item: MenuItem, restaurantId: string, restaurantName: string, mode: OrderMode) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  setAddress: (address: string) => void;
  setTableNumber: (table: string) => void;
  totalItems: number;
  totalPrice: number;
}

const CART_STORAGE_KEY = "rb_cart_v1";
const CART_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CartContext = createContext<CartContextValue | null>(null);

function loadStoredCart(): Omit<StoredCart, "updatedAt"> | null {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;

    const data = JSON.parse(raw) as StoredCart;
    const age = Date.now() - new Date(data.updatedAt).getTime();
    if (age > CART_TTL_MS) {
      localStorage.removeItem(CART_STORAGE_KEY);
      return null;
    }

    return {
      items: data.items ?? [],
      mode: data.mode ?? null,
      address: data.address ?? null,
      tableNumber: data.tableNumber ?? null,
      restaurantId: data.restaurantId ?? null,
      restaurantName: data.restaurantName ?? null,
    };
  } catch {
    localStorage.removeItem(CART_STORAGE_KEY);
    return null;
  }
}

function persistCart(state: Omit<StoredCart, "updatedAt">) {
  if (state.items.length === 0) {
    localStorage.removeItem(CART_STORAGE_KEY);
    return;
  }

  const payload: StoredCart = { ...state, updatedAt: new Date().toISOString() };
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(payload));
}

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const stored = loadStoredCart();

  const [items, setItems] = useState<CartItem[]>(stored?.items ?? []);
  const [mode, setMode] = useState<OrderMode>(stored?.mode ?? null);
  const [address, setAddressState] = useState<string | null>(stored?.address ?? null);
  const [tableNumber, setTableNumberState] = useState<string | null>(stored?.tableNumber ?? null);
  const [restaurantId, setRestaurantId] = useState<string | null>(stored?.restaurantId ?? null);
  const [restaurantName, setRestaurantName] = useState<string | null>(stored?.restaurantName ?? null);

  useEffect(() => {
    persistCart({ items, mode, address, tableNumber, restaurantId, restaurantName });
  }, [items, mode, address, tableNumber, restaurantId, restaurantName]);

  const addItem = (item: MenuItem, rId: string, rName: string, newMode: OrderMode) => {
    setMode(newMode);
    setRestaurantId(rId);
    setRestaurantName(rName);
    setItems((prev) => {
      const existing = prev.find((ci) => ci.item.id === item.id);
      if (existing) {
        return prev.map((ci) =>
          ci.item.id === item.id ? { ...ci, quantity: ci.quantity + 1 } : ci
        );
      }
      return [...prev, { item, quantity: 1, restaurantId: rId, restaurantName: rName }];
    });
  };

  const removeItem = (itemId: string) => {
    setItems((prev) => {
      const next = prev.filter((ci) => ci.item.id !== itemId);
      if (next.length === 0) {
        setMode(null);
        setRestaurantId(null);
        setRestaurantName(null);
        setAddressState(null);
        setTableNumberState(null);
      }
      return next;
    });
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemId);
      return;
    }
    setItems((prev) =>
      prev.map((ci) => (ci.item.id === itemId ? { ...ci, quantity } : ci))
    );
  };

  const clearCart = () => {
    setItems([]);
    setMode(null);
    setRestaurantId(null);
    setRestaurantName(null);
    setAddressState(null);
    setTableNumberState(null);
    localStorage.removeItem(CART_STORAGE_KEY);
  };

  const totalItems = items.reduce((sum, ci) => sum + ci.quantity, 0);
  const totalPrice = items.reduce((sum, ci) => sum + ci.item.price * ci.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        mode,
        address,
        tableNumber,
        restaurantId,
        restaurantName,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        setAddress: setAddressState,
        setTableNumber: setTableNumberState,
        totalItems,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCartContext = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCartContext must be used within CartProvider");
  return ctx;
};
