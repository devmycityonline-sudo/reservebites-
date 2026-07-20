import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  PublicWalkInBranch,
  WalkInEntry,
  WalkInJoinPayload,
  WalkInJoinResponse,
  WalkInQueueTab,
  WalkInStatusResponse,
} from '@/types/walkin';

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

export const walkinApi = {
  getPublicBranch: (walkinQrToken: string) =>
    api
      .get<ApiEnvelope<PublicWalkInBranch>>(`/api/public/walkin/${walkinQrToken}/branch/`)
      .then(unwrap),

  join: (branchId: number, data: WalkInJoinPayload) =>
    api
      .post<ApiEnvelope<WalkInJoinResponse>>(`/api/walkin/${branchId}/join/`, data)
      .then(unwrap),

  getStatus: (token: string) =>
    api.get<ApiEnvelope<WalkInStatusResponse>>(`/api/walkin/status/${token}/`).then(unwrap),

  cancel: (token: string) =>
    api.post<ApiEnvelope<WalkInStatusResponse>>(`/api/walkin/status/${token}/cancel/`).then(unwrap),

  confirmSeat: (token: string) =>
    api.post<ApiEnvelope<WalkInStatusResponse>>(`/api/walkin/status/${token}/seat/`).then(unwrap),

  getQueue: (restaurantId: number, branchId: number, status: WalkInQueueTab | 'active' = 'active') =>
    api
      .get<ApiEnvelope<WalkInEntry[]>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/walkin/`,
        { params: { status } },
      )
      .then(unwrap),

  action: (
    restaurantId: number,
    branchId: number,
    id: number,
    action: 'call' | 'seat' | 'cancel' | 'no_show' | 'merge_and_call',
    options?: {
      tableId?: number;
      tableIds?: number[];
      primaryTableId?: number;
    },
  ) =>
    api
      .patch<ApiEnvelope<WalkInEntry>>(
        `/api/restaurants/my/${restaurantId}/branches/${branchId}/walkin/${id}/action/`,
        {
          action,
          ...(options?.tableId != null ? { table_id: options.tableId } : {}),
          ...(options?.tableIds != null ? { table_ids: options.tableIds } : {}),
          ...(options?.primaryTableId != null ? { primary_table_id: options.primaryTableId } : {}),
        },
      )
      .then(unwrap),
};
