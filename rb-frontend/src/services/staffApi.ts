import type { AxiosResponse } from 'axios';
import axios from 'axios';

import api from '@/lib/axios';
import {
  ApiRequestError,
  extractApiErrorMessage,
  extractApiFieldErrors,
  getApiErrorMessage,
  toApiRequestError,
} from '@/lib/apiErrors';
import type { StaffPermissions } from '@/lib/staffAuth';

export { ApiRequestError };

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
  errors?: Record<string, unknown>;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    const fields = extractApiFieldErrors(response?.data);
    throw new ApiRequestError(
      Object.keys(fields).length > 0
        ? 'Please fix the highlighted fields'
        : extractApiErrorMessage(response?.data) ||
            String(response?.data?.error || response?.data?.message || 'Request failed'),
      fields,
      response?.data,
    );
  }
  return response.data.data;
}

async function request<T>(promise: Promise<AxiosResponse<ApiEnvelope<T>>>): Promise<T> {
  try {
    const response = await promise;
    return unwrap(response);
  } catch (err: unknown) {
    if (err instanceof ApiRequestError) throw err;
    if (axios.isAxiosError(err)) {
      throw toApiRequestError(err, getApiErrorMessage(err, 'Request failed'));
    }
    throw toApiRequestError(err, 'Request failed');
  }
}

export interface StaffMember {
  id: number;
  user_id: number;
  name: string;
  username: string;
  email: string;
  phone?: string;
  branch: number | null;
  branch_name: string | null;
  is_active: boolean;
  /** Fixed Access Level id, or null when legacy custom permissions remain. */
  role?: 'waiter' | 'manager' | 'kitchen' | 'pos_manager' | null;
  permissions: StaffPermissions;
  created_at: string;
  has_pos_pin?: boolean;
}

export interface CreateStaffPayload {
  username: string;
  password: string;
  name: string;
  email?: string;
  phone?: string;
  branch_id?: number | null;
  /** Required Access Level — permissions are derived server-side. */
  role: 'waiter' | 'manager' | 'kitchen' | 'pos_manager';
}

export interface UpdateStaffPayload {
  name?: string;
  email?: string;
  phone?: string;
  branch_id?: number | null;
  /** Access Level — permissions are derived server-side. */
  role?: 'waiter' | 'manager' | 'kitchen' | 'pos_manager';
  is_active?: boolean;
}

const staffApi = {
  list: (restaurantId: number) =>
    request(api.get<ApiEnvelope<StaffMember[]>>(`/api/restaurants/my/${restaurantId}/staff/`)),

  get: (restaurantId: number, staffId: number) =>
    request(api.get<ApiEnvelope<StaffMember>>(`/api/restaurants/my/${restaurantId}/staff/${staffId}/`)),

  create: (restaurantId: number, data: CreateStaffPayload) =>
    request(api.post<ApiEnvelope<StaffMember>>(`/api/restaurants/my/${restaurantId}/staff/`, data)),

  update: (restaurantId: number, staffId: number, data: UpdateStaffPayload) =>
    request(
      api.patch<ApiEnvelope<StaffMember>>(`/api/restaurants/my/${restaurantId}/staff/${staffId}/`, data),
    ),

  deactivate: (restaurantId: number, staffId: number) =>
    request(api.delete<ApiEnvelope<null>>(`/api/restaurants/my/${restaurantId}/staff/${staffId}/`)),

  resetPassword: (restaurantId: number, staffId: number, newPassword: string) =>
    request(
      api.post<ApiEnvelope<null>>(`/api/restaurants/my/${restaurantId}/staff/${staffId}/reset-password/`, {
        new_password: newPassword,
      }),
    ),
};

export default staffApi;
