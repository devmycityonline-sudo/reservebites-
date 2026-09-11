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
  PaginatedPublicRestaurantReviews,
  MenuItemSearchResponse,
  MenuItemDiscoverResponse,
} from '@/types/customer';

function mapPublicListItemToCard(item: PublicRestaurantListItem): RestaurantCard {
  return {
    ...item,
    cuisine_types: item.cuisine_types?.length ? item.cuisine_types : (item.cuisine_tags ?? []),
    service_types: item.service_types?.length ? item.service_types : (item.supported_order_modes ?? []),
    is_open_now: item.is_open_now ?? item.is_open ?? false,
  };
}

export { mapPublicListItemToCard };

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
  getHomeNearbyRestaurants: (
    params?: { city?: string; limit?: number; lat?: number; lng?: number },
    signal?: AbortSignal,
  ) =>
    api
      .get<{ results: PublicRestaurantListItem[] }>('/api/public/home/nearby-restaurants/', { params, signal })
      .then((res) => res.data.results.map(mapPublicListItemToCard)),

  getHomeMarqueeCategories: (params?: { city?: string; limit?: number }, signal?: AbortSignal) =>
    api
      .get<{ results: MarqueeCategory[] }>('/api/public/home/marquee-categories/', { params, signal })
      .then((res) => res.data.results),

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

  getPublicBranchMenuItemLabels: (branchId: number, itemIds: number[]) =>
    api.get<{ items: Array<{ id: number; name: string }> }>(
      `/api/public/branches/${branchId}/menu-item-labels/`,
      { params: { ids: itemIds.join(',') } },
    ),

  getPublicRestaurantReviews: (
    restaurantId: number,
    params?: { branch_id?: number; page?: number; page_size?: number },
  ) =>
    api
      .get<PaginatedPublicRestaurantReviews>(`/api/public/restaurants/${restaurantId}/reviews/`, { params })
      .then((res) => res.data),

  getSearchSuggestions: (city?: string | null, signal?: AbortSignal) =>
    api
      .get<SearchSuggestionsResponse>('/api/public/search/suggestions/', {
        params: city ? { city } : undefined,
        signal,
      })
      .then((res) => res.data),

  searchMenuItems: (
    params: { q: string; city?: string; limit?: number; pure_veg?: boolean },
    signal?: AbortSignal,
  ) =>
    api
      .get<MenuItemSearchResponse>('/api/public/menu-items/search/', { params, signal })
      .then((res) => res.data),

  discoverMenuItems: (
    params?: Partial<RestaurantListParams> & { limit?: number },
    signal?: AbortSignal,
  ) =>
    api
      .get<MenuItemDiscoverResponse>('/api/public/menu-items/discover/', {
        params: {
          ...toPublicListParams(params),
          limit: params?.limit ?? 24,
        },
        signal,
      })
      .then((res) => res.data),
};

export interface SearchSuggestionsResponse {
  city: string | null;
  popular_near_you: string[];
  explore_cuisines: string[];
}

export interface MarqueeCategory {
  id: number;
  name: string;
  image: string | null;
  restaurant_count: number;
}

// ── Cart ─────────────────────────────────────────────────────────────────

export const cartApi = {
  get: () =>
    api.get<CartAPI>('/api/cart/'),

  addItem: (payload: AddToCartPayload) =>
    api.post<CartAPI>('/api/cart/add/', payload),

  updateItem: (
    itemId: number,
    quantity: number,
    options?: { special_instructions?: string },
  ) =>
    api.patch<CartAPI>(`/api/cart/items/${itemId}/`, {
      quantity,
      ...(options?.special_instructions !== undefined
        ? { special_instructions: options.special_instructions }
        : {}),
    }),

  updateItemInstructions: (itemId: number, special_instructions: string) =>
    api.patch<CartAPI>(`/api/cart/items/${itemId}/`, { special_instructions }),

  removeItem: (itemId: number) =>
    api.delete<CartAPI>(`/api/cart/items/${itemId}/`),

  clear: () =>
    api.delete('/api/cart/clear/'),
};

// ── Favorites ────────────────────────────────────────────────────────────

export const favoritesApi = {
  list: async () => {
    const res = await api.get<PublicRestaurantListItem[]>('/api/favorites/');
    return {
      ...res,
      data: res.data.map(mapPublicListItemToCard),
    };
  },

  check: (restaurantId: number) =>
    api.get<{ is_favorited: boolean }>('/api/favorites/', { params: { restaurant_id: restaurantId } }),

  add: async (restaurantId: number) => {
    const res = await api.post<PublicRestaurantListItem>('/api/favorites/', { restaurant_id: restaurantId });
    return {
      ...res,
      data: mapPublicListItemToCard(res.data),
    };
  },

  remove: (restaurantId: number) =>
    api.delete(`/api/favorites/${restaurantId}/`),
};

// ── Orders ────────────────────────────────────────────────────────────────

export const orderApi = {
  place: (payload: PlaceOrderPayload) =>
    api.post<OrderAPI>('/api/orders/place/', payload),

  /** Legacy list — prefer ordersApi.myOrders (/api/orders/my/). Paginated. */
  list: (params?: {
    service_type?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }) =>
    api.get<{
      success: boolean;
      data: {
        results: OrderAPI[];
        count: number;
        page: number;
        page_size: number;
        total_pages: number;
      };
      message?: string;
    }>('/api/orders/', { params }),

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
