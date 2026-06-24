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
  DeliveryAgentProfile,
  DeliveryOrder,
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

export const deliveryAgentApi = {
  register: (formData: FormData) =>
    api.post('/api/auth/delivery/register/', formData),

  getProfile: () =>
    api.get<DeliveryAgentProfile>('/api/delivery/profile/'),

  toggleOnline: () =>
    api.post<{ is_online: boolean }>('/api/delivery/toggle-online/'),

  availableOrders: () =>
    api.get<DeliveryOrder[]>('/api/delivery/orders/available/'),

  myOrders: () =>
    api.get<DeliveryOrder[]>('/api/delivery/orders/my/'),

  acceptOrder: (orderNumber: string) =>
    api.post<DeliveryOrder>(`/api/delivery/orders/${orderNumber}/accept/`),

  updateStatus: (orderNumber: string, status: string) =>
    api.post<DeliveryOrder>(`/api/delivery/orders/${orderNumber}/update-status/`, { status }),
};

export const adminAgentApi = {
  list: (status?: string) =>
    api.get<DeliveryAgentProfile[]>('/api/admin/agents/', { params: status ? { status } : {} }),

  detail: (id: number) =>
    api.get<DeliveryAgentProfile>(`/api/admin/agents/${id}/`),

  approve: (id: number) =>
    api.post<DeliveryAgentProfile>(`/api/admin/agents/${id}/approve/`),

  reject: (id: number, reason: string) =>
    api.post<DeliveryAgentProfile>(`/api/admin/agents/${id}/reject/`, { reason }),
};
