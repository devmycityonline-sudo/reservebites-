import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { OwnerTakeawayOrdersResponse, TakeawayOrderListFilters } from '@/types/order';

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

export const staffOrdersApi = {
  list: (
    restaurantId: number,
    branchId: number,
    filters?: TakeawayOrderListFilters & { search?: string },
  ) =>
    api
      .get<ApiEnvelope<OwnerTakeawayOrdersResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/staff-orders/`,
        { params: filters },
      )
      .then(unwrap),
};
