import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';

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

export type BranchSettings = {
  delivery_fee: string;
  delivery_fee_type: 'flat';
  pos_service_charge_percent: string;
  pos_gst_percent: string;
  pos_gst_mode: 'intra_state' | 'inter_state';
  pos_discount_auto_limit_percent: string;
  has_pos_manager_pin: boolean;
};

export const branchSettingsApi = {
  get: (restaurantId: number, branchId: number) =>
    api
      .get<ApiEnvelope<BranchSettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/settings/`,
      )
      .then(unwrap),

  update: (
    restaurantId: number,
    branchId: number,
    payload: Partial<
      Pick<
        BranchSettings,
        'delivery_fee' | 'delivery_fee_type' | 'pos_discount_auto_limit_percent'
      >
    > & { pos_manager_pin?: string },
  ) =>
    api
      .patch<ApiEnvelope<BranchSettings>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/settings/`,
        payload,
      )
      .then(unwrap),
};
