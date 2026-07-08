import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  CreateDriveThroughOrderPayload,
  DriveThroughSettings,
  PublicDriveThroughOptions,
} from '@/types/driveThrough';
import type { TakeawayOrder } from '@/types/order';
import { TakeawayOrderError } from '@/services/ordersApi';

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
      throw new TakeawayOrderError(
        String(body.error || body.message || 'Request failed'),
        body.errors as Record<string, unknown> | undefined,
        axiosErr.response?.status,
      );
    }
    throw err;
  }
}

export const driveThroughApi = {
  getPublicOptions: (branchId: number) =>
    request(
      api.get<ApiEnvelope<PublicDriveThroughOptions>>(
        `/api/branches/${branchId}/drive-through/options/`,
      ),
    ),

  getSettings: (restaurantId: number, branchId: number) =>
    request(
      api.get<ApiEnvelope<DriveThroughSettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/drive-through/settings/`,
      ),
    ),

  saveSettings: (restaurantId: number, branchId: number, data: Partial<DriveThroughSettings>) =>
    request(
      api.patch<ApiEnvelope<DriveThroughSettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/drive-through/settings/`,
        data,
      ),
    ),

  createOrder: (payload: CreateDriveThroughOrderPayload) =>
    request(api.post<ApiEnvelope<TakeawayOrder>>('/api/orders/drive-through/', payload)),

  getQueueStatus: (branchId: number, orderNumber: string) =>
    request(
      api.get<
        ApiEnvelope<{
          your_position: number;
          orders_ahead: number;
          estimated_wait_minutes: number;
          current_status: string;
          arrived: boolean;
          order_status: string;
        }>
      >(`/api/branches/${branchId}/drive-through/queue-status/`, {
        params: { order_number: orderNumber },
      }),
    ),

  imHere: (orderNumber: string) =>
    request(api.post<ApiEnvelope<{ arrived: boolean; queue_status: string }>>(`/api/orders/${orderNumber}/im-here/`)),

  getOwnerQueue: (
    restaurantId: number,
    branchId: number,
    options?: { queue?: 'completed' },
  ) =>
    request(
      api.get<ApiEnvelope<import('@/types/order').TakeawayOrder[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/drive-through/queue/`,
        { params: options?.queue ? { queue: options.queue } : undefined },
      ),
    ),

  queueAction: (
    restaurantId: number,
    branchId: number,
    orderId: number,
    action: string,
    extra?: { rejection_reason?: string; prep_minutes?: number },
  ) =>
    request(
      api.post<ApiEnvelope<import('@/types/order').TakeawayOrder>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/drive-through/queue/${orderId}/action/`,
        { action, ...extra },
      ),
    ),
};
