import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  CreateTakeawayOrderPayload,
  OrderTrackData,
  TakeawayOrder,
  TakeawayOrderListFilters,
  TakeawayOrderListResponse,
  UpdateTakeawayStatusPayload,
} from '@/types/order';

export interface ActiveOrder {
  id: number;
  order_number: string;
  status: string;
  restaurant_name: string;
  service_type: 'delivery' | 'dine_in' | 'takeaway' | 'drive_through';
  estimated_minutes: number | null;
}

export type ActiveOrderResponse = ActiveOrder | Record<string, never>;

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  errors?: Record<string, unknown>;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

export class TakeawayOrderError extends Error {
  errors?: Record<string, unknown>;
  status?: number;

  constructor(message: string, errors?: Record<string, unknown>, status?: number) {
    super(message);
    this.name = 'TakeawayOrderError';
    this.errors = errors;
    this.status = status;
  }
}

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  try {
    const response = await promise;
    return unwrap(response);
  } catch (err: unknown) {
    const axiosErr = err as { response?: AxiosResponse<ApiEnvelope<T>>; message?: string };
    const body = axiosErr.response?.data;
    if (body && body.success === false) {
      throw new TakeawayOrderError(
        String(body.error || body.message || 'Request failed'),
        body.errors as Record<string, unknown> | undefined,
        axiosErr.response?.status,
      );
    }
    throw err;
  }
}

export const ordersApi = {
  createTakeawayOrder: (payload: CreateTakeawayOrderPayload) =>
    request(api.post<ApiEnvelope<TakeawayOrder>>('/api/orders/takeaway/', payload)),

  createDriveThroughOrder: (payload: import('@/types/driveThrough').CreateDriveThroughOrderPayload) =>
    request(api.post<ApiEnvelope<TakeawayOrder>>('/api/orders/drive-through/', payload)),

  listTakeawayOrders: (
    restaurantId: number,
    branchId: number,
    filters?: TakeawayOrderListFilters,
  ) =>
    request(
      api.get<ApiEnvelope<TakeawayOrderListResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway-orders/`,
        {
          params: {
            ...filters,
            ...(filters?.pickup_queue ? { pickup_queue: 'true' } : {}),
          },
        },
      ),
    ),

  listPickupOrders: (restaurantId: number, branchId: number, filters?: Omit<TakeawayOrderListFilters, 'pickup_queue'>) =>
    request(
      api.get<ApiEnvelope<TakeawayOrderListResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway-orders/`,
        { params: { ...filters, pickup_queue: 'true' } },
      ),
    ),

  getOrder: (restaurantId: number, branchId: number, orderId: number) =>
    request(
      api.get<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway-orders/${orderId}/`,
      ),
    ),

  updateStatus: (
    restaurantId: number,
    branchId: number,
    orderId: number,
    payload: UpdateTakeawayStatusPayload,
  ) =>
    request(
      api.patch<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway-orders/${orderId}/status/`,
        payload,
      ),
    ),

  cancel: (
    restaurantId: number,
    branchId: number,
    orderId: number,
    cancelledReason: string,
    version?: number,
  ) =>
    request(
      api.post<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway-orders/${orderId}/cancel/`,
        { cancelled_reason: cancelledReason, ...(version !== undefined ? { version } : {}) },
      ),
    ),

  placeOrder: (payload: CreateTakeawayOrderPayload) =>
    request(api.post<ApiEnvelope<TakeawayOrder>>('/api/orders/takeaway/', payload)),

  myOrders: (filters?: { order_type?: string; status?: string; page?: number; page_size?: number }) =>
    request(
      api.get<ApiEnvelope<TakeawayOrderListResponse>>('/api/orders/my/', { params: filters }),
    ),

  myOrderDetail: (id: number) =>
    request(api.get<ApiEnvelope<TakeawayOrder>>(`/api/orders/my/${id}/`)),

  cancelMyOrder: (id: number, reason?: string) =>
    request(
      api.patch<ApiEnvelope<TakeawayOrder>>(`/api/orders/my/${id}/cancel/`, {
        cancellation_reason: reason,
      }),
    ),

  submitOrderReview: (orderId: number, payload: { rating: number; comment?: string }) =>
    request(
      api.post<
        ApiEnvelope<{
          id: number;
          rating: number;
          comment: string;
          order_id: number;
          has_review: boolean;
          review_rating: number;
          created_at: string;
        }>
      >(`/api/orders/my/${orderId}/review/`, payload),
    ),

  trackOrder: (orderNumber: string) =>
    request(api.get<ApiEnvelope<OrderTrackData>>(`/api/orders/track/${orderNumber}/`)),

  getActiveOrder: () =>
    api.get<ActiveOrderResponse>('/api/orders/active/').then((res) => res.data),
};
