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
  PaginatedRestaurants,
  PublicRestaurantListItem,
} from '@/types/customer';

function mapPublicListItemToCard(item: PublicRestaurantListItem): RestaurantCard {
  return {
    ...item,
    cuisine_types: item.cuisine_types?.length ? item.cuisine_types : (item.cuisine_tags ?? []),
    service_types: item.service_types?.length ? item.service_types : (item.supported_order_modes ?? []),
    is_open_now: item.is_open_now ?? item.is_open ?? false,
  };
}

function toPublicListParams(params?: RestaurantListParams) {
  if (!params) return undefined;
  const { service_type, order_mode, ...rest } = params;
  return {
    ...rest,
    order_mode: order_mode ?? service_type,
  };
}

// ── Public (unauthenticated) discovery API ───────────────────────────────

export const publicApi = {
  getPublicRestaurants: async (params?: RestaurantListParams, signal?: AbortSignal) => {
    const res = await api.get<PaginatedRestaurants<PublicRestaurantListItem>>(
      '/api/public/restaurants/',
      { params: toPublicListParams(params), signal },
    );
    return {
      ...res,
      data: res.data.results.map(mapPublicListItemToCard),
      pagination: {
        page: res.data.page,
        page_size: res.data.page_size,
        total: res.data.total,
        total_pages: res.data.total_pages,
      },
    };
  },

  getPublicRestaurantDetail: (slug: string) =>
    api.get<RestaurantDetail>(`/api/public/restaurants/${slug}/`),

  getPublicBranchMenu: (branchId: number) =>
    api.get<MenuCategory[]>(`/api/public/branches/${branchId}/menu/`),
};

// ── Restaurants (legacy discover URLs — cart/table order still use these) ─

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
