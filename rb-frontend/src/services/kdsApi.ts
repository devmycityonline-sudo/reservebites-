import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { KdsAggregateTile, KdsMenuItemAvailability } from '@/lib/branchKdsWebSocket';
import type {
  KdsQueueOrder,
  TakeawayOrder,
  UpdateKdsItemStatusPayload,
  UpdateKdsItemStatusResponse,
  UpdateTakeawayStatusPayload,
} from '@/types/order';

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

export const kdsApi = {
  getQueue: (restaurantId: number, branchId: number, since?: string) =>
    request(
      api.get<ApiEnvelope<KdsQueueOrder[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/queue/`,
        { params: since ? { since } : undefined },
      ),
    ),

  getOrderDetail: (restaurantId: number, branchId: number, orderId: number) =>
    request(
      api.get<ApiEnvelope<TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/orders/${orderId}/`,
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
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/orders/${orderId}/status/`,
        payload,
      ),
    ),

  updateItemKitchenStatus: (
    restaurantId: number,
    branchId: number,
    itemId: number,
    payload: UpdateKdsItemStatusPayload,
  ) =>
    request(
      api.patch<ApiEnvelope<UpdateKdsItemStatusResponse>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/items/${itemId}/status/`,
        payload,
      ),
    ),

  getAggregate: (restaurantId: number, branchId: number) =>
    request(
      api.get<ApiEnvelope<KdsAggregateTile[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/aggregate/`,
      ),
    ),

  startBatchPrep: (restaurantId: number, branchId: number, batchId: number) =>
    request(
      api.post<ApiEnvelope<KdsAggregateTile[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/batches/${batchId}/start-prep/`,
      ),
    ),

  markBatchReady: (restaurantId: number, branchId: number, batchId: number) =>
    request(
      api.post<ApiEnvelope<KdsAggregateTile[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/batches/${batchId}/mark-ready/`,
      ),
    ),

  bumpOrder: (restaurantId: number, branchId: number, orderId: number, payload: { version: number }) =>
    request(
      api.post<ApiEnvelope<KdsQueueOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/orders/${orderId}/bump/`,
        payload,
      ),
    ),

  getUnavailableMenuItems: (restaurantId: number, branchId: number) =>
    request(
      api.get<ApiEnvelope<KdsMenuItemAvailability[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/menu-items/unavailable/`,
      ),
    ),

  eightySixMenuItem: (restaurantId: number, branchId: number, menuItemId: number) =>
    request(
      api.post<ApiEnvelope<KdsMenuItemAvailability>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/menu-items/${menuItemId}/eighty-six/`,
      ),
    ),

  restockMenuItem: (restaurantId: number, branchId: number, menuItemId: number) =>
    request(
      api.post<ApiEnvelope<KdsMenuItemAvailability>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/kds/menu-items/${menuItemId}/restock/`,
      ),
    ),
};
