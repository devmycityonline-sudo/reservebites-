import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { StaffPermissions } from '@/lib/staffAuth';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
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
  permissions: StaffPermissions;
}

export interface UpdateStaffPayload {
  name?: string;
  email?: string;
  phone?: string;
  branch_id?: number | null;
  permissions?: StaffPermissions;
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
