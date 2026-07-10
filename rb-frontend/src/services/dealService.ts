import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { PublicRestaurantDeal, RestaurantDeal, RestaurantDealWritePayload } from '@/types/deal';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  errors?: Record<string, unknown>;
};

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  const response = await promise;
  if (!response.data?.success) {
    throw new Error(String(response.data?.error || response.data?.message || 'Request failed'));
  }
  return response.data.data;
}

export const dealApi = {
  list: (restaurantId: number) =>
    request(api.get<ApiEnvelope<RestaurantDeal[]>>(`/api/restaurants/my/${restaurantId}/deals/`)),

  create: (restaurantId: number, payload: RestaurantDealWritePayload) =>
    request(
      api.post<ApiEnvelope<RestaurantDeal>>(`/api/restaurants/my/${restaurantId}/deals/`, payload),
    ),

  update: (restaurantId: number, id: number, payload: Partial<RestaurantDealWritePayload>) =>
    request(
      api.patch<ApiEnvelope<RestaurantDeal>>(
        `/api/restaurants/my/${restaurantId}/deals/${id}/`,
        payload,
      ),
    ),

  delete: (restaurantId: number, id: number) =>
    request(api.delete<ApiEnvelope<null>>(`/api/restaurants/my/${restaurantId}/deals/${id}/`)),

  listPublic: (slug: string) =>
    request(api.get<ApiEnvelope<PublicRestaurantDeal[]>>(`/api/restaurants/${slug}/deals/`)),
};
