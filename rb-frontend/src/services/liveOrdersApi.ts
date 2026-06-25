import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { TakeawayOrder, TakeawayOrderListResponse } from '@/types/order';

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

export const liveOrdersApi = {
  list: (
    restaurantId: number,
    branchId: number,
    params?: {
      queue?: 'new' | 'preparing' | 'ready' | 'completed';
      status?: string;
      search?: string;
      page?: number;
      page_size?: number;
    },
  ) =>
    request(
      api.get<ApiEnvelope<TakeawayOrderListResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/live-orders/`,
        { params },
      ),
    ),
};
