import api from '@/lib/axios';
import type {
  RestaurantCard,
  RestaurantDetail,
  MenuCategory,
  CartAPI,
  AddToCartPayload,
  OrderAPI,
  PlaceOrderPayload,
  RestaurantListParams,
} from '@/types/customer';

// ── Restaurants ───────────────────────────────────────────────────────────

export const restaurantApi = {
  list: (params?: RestaurantListParams) => {
    const url = params?.category ? '/api/restaurants/' : '/api/discover/restaurants/';
    return api.get<RestaurantCard[]>(url, { params });
  },

  detail: (slug: string) =>
    api.get<RestaurantDetail>(`/api/restaurants/${slug}/`),

  branchMenu: (slug: string, branchId: number) =>
    api.get<MenuCategory[]>(`/api/restaurants/${slug}/branches/${branchId}/menu/`),
};

// ── Cart ─────────────────────────────────────────────────────────────────

export const cartApi = {
  get: () =>
    api.get<CartAPI>('/api/cart/'),

  addItem: (payload: AddToCartPayload) =>
    api.post<CartAPI>('/api/cart/add/', payload),

  updateItem: (itemId: number, quantity: number) =>
    api.patch<CartAPI>(`/api/cart/items/${itemId}/`, { quantity }),

  removeItem: (itemId: number) =>
    api.delete<CartAPI>(`/api/cart/items/${itemId}/`),

  clear: () =>
    api.delete('/api/cart/clear/'),
};

// ── Orders ────────────────────────────────────────────────────────────────

export const orderApi = {
  place: (payload: PlaceOrderPayload) =>
    api.post<OrderAPI>('/api/orders/place/', payload),

  list: (params?: { service_type?: string; status?: string }) =>
    api.get<OrderAPI[]>('/api/orders/', { params }),

  detail: (orderNumber: string) =>
    api.get<OrderAPI>(`/api/orders/${orderNumber}/`),

  cancel: (orderNumber: string) =>
    api.post<OrderAPI>(`/api/orders/${orderNumber}/cancel/`),
};
