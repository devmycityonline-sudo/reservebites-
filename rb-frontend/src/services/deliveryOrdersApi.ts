import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { TakeawayOrder, TakeawayOrderListResponse, UpdateTakeawayStatusPayload } from '@/types/order';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  const response = await promise;
  return unwrap(response);
}

export const deliveryOrdersApi = {
  list: (
    restaurantId: number,
    branchId: number,
    params?: { queue?: 'new' | 'preparing' | 'ready' | 'completed'; status?: string },
  ) =>
    request(
      api.get<ApiEnvelope<TakeawayOrderListResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/delivery-orders/`,
        { params },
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
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/delivery-orders/${orderId}/status/`,
        payload,
      ),
    ),
};
