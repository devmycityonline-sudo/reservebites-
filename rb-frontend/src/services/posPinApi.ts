import api from '@/lib/axios';

type Envelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
};

export type PosPinPolicy = {
  /** Fixed PIN length (always 4). min/max kept for older clients — both equal length. */
  length?: number;
  min_length: number;
  max_length: number;
  max_failed_attempts: number;
  lockout_minutes: number;
};

export type PosPinStatus = PosPinPolicy & {
  requires_pin: boolean;
  has_pin: boolean;
  unlocked: boolean;
  owner_bypass?: boolean;
  idle_relock_seconds?: number;
};

export type PosPinVerifyResult = PosPinPolicy & {
  unlocked: boolean;
  branch_id: number;
  session_id: string;
};

export type PosPinErrorData = Partial<PosPinPolicy> & {
  code?: string;
  remaining_attempts?: number | null;
  locked_until?: string | null;
  owner_bypass?: boolean;
};

function unwrap<T>(body: Envelope<T>): T {
  if (!body?.success) {
    throw Object.assign(new Error(body?.error || body?.message || 'Request failed'), {
      data: (body as Envelope<T> & { data?: PosPinErrorData }).data,
    });
  }
  return body.data;
}

export const posPinApi = {
  status: async (params: { branch_id: number; session_id?: string }) => {
    const res = await api.get<Envelope<PosPinStatus>>('/api/pos/pin/status/', { params });
    return unwrap(res.data);
  },

  verify: async (payload: { branch_id: number; session_id: string; pin: string }) => {
    try {
      const res = await api.post<Envelope<PosPinVerifyResult>>('/api/pos/pin/verify/', payload);
      return unwrap(res.data);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: Envelope<PosPinErrorData> }; message?: string };
      const body = axiosErr.response?.data;
      throw Object.assign(new Error(body?.error || body?.message || axiosErr.message || 'PIN failed'), {
        data: body?.data ?? body,
      });
    }
  },

  confirmLogout: async (payload: { branch_id: number; session_id: string; pin: string }) => {
    try {
      const res = await api.post<Envelope<{ confirmed: boolean }>>('/api/pos/logout-confirm/', payload);
      return unwrap(res.data);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: Envelope<PosPinErrorData> }; message?: string };
      const body = axiosErr.response?.data;
      throw Object.assign(new Error(body?.error || body?.message || axiosErr.message || 'Logout PIN failed'), {
        data: body?.data ?? body,
      });
    }
  },

  lock: async (payload: { session_id: string }) => {
    const res = await api.post<Envelope<{ locked: boolean }>>('/api/pos/pin/lock/', payload);
    return unwrap(res.data);
  },

  setStaffPin: async (
    restaurantId: number,
    staffId: number,
    payload: { pin: string; branch_id?: number },
  ) => {
    const res = await api.post<Envelope<{ has_pos_pin: boolean; staff_id: number; branch_id: number }>>(
      `/api/restaurants/my/${restaurantId}/staff/${staffId}/pos-pin/`,
      payload,
    );
    if (!res.data.success) {
      throw new Error(res.data.error || res.data.message || 'Could not save PIN');
    }
    return res.data.data;
  },

  revokeStaffPin: async (restaurantId: number, staffId: number, branchId?: number) => {
    const res = await api.delete<Envelope<{ has_pos_pin: boolean; revoked: boolean }>>(
      `/api/restaurants/my/${restaurantId}/staff/${staffId}/pos-pin/`,
      { params: branchId ? { branch_id: branchId } : undefined },
    );
    if (!res.data.success) {
      throw new Error(res.data.error || res.data.message || 'Could not revoke PIN');
    }
    return res.data.data;
  },
};
