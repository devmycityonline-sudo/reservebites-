import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  OwnerTakeawayOrdersResponse,
  TakeawayOrder,
  TakeawayOrderListFilters,
  TakeawaySettings,
  UpdateTakeawayStatusPayload,
} from '@/types/order';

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

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  try {
    const response = await promise;
    return unwrap(response);
  } catch (err: unknown) {
    const axiosErr = err as { response?: AxiosResponse<ApiEnvelope<T>>; message?: string };
    const body = axiosErr.response?.data;
    if (body && body.success === false) {
      throw new Error(String(body.error || body.message || 'Request failed'));
    }
    throw err;
  }
}

export const takeawayApi = {
  getSettings: (restaurantId: number, branchId: number) =>
    request(
      api.get<ApiEnvelope<TakeawaySettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/settings/`,
      ),
    ),

  updateSettings: (restaurantId: number, branchId: number, data: Partial<TakeawaySettings>) =>
    request(
      api.patch<ApiEnvelope<TakeawaySettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/settings/`,
        data,
      ),
    ),

  getOwnerOrders: (
    restaurantId: number,
    branchId: number,
    filters?: TakeawayOrderListFilters & { date?: string },
  ) =>
    request(
      api.get<ApiEnvelope<OwnerTakeawayOrdersResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/orders/`,
        { params: filters },
      ),
    ),

  getQueue: (
    restaurantId: number,
    branchId: number,
    since?: string,
    options?: { queue?: 'completed' },
  ) =>
    request(
      api.get<ApiEnvelope<TakeawayOrder[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/queue/`,
        {
          params: {
            ...(since ? { since } : {}),
            ...(options?.queue ? { queue: options.queue } : {}),
          },
        },
      ),
    ),

  getOrderDetail: (restaurantId: number, branchId: number, orderId: number) =>
    request(
      api.get<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/orders/${orderId}/`,
      ),
    ),

  updateOrderStatus: (
    restaurantId: number,
    branchId: number,
    orderId: number,
    payload: UpdateTakeawayStatusPayload,
  ) =>
    request(
      api.patch<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/orders/${orderId}/status/`,
        payload,
      ),
    ),

  ownerCancelOrder: (
    restaurantId: number,
    branchId: number,
    orderId: number,
    reason: string,
  ) =>
    request(
      api.patch<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/takeaway/orders/${orderId}/cancel/`,
        { cancellation_reason: reason },
      ),
    ),
};
