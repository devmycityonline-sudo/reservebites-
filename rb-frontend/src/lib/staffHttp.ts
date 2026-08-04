import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getApiBaseUrl } from '@/lib/apiConfig';
import { getApiErrorMessage } from '@/lib/apiErrors';
import {
  getStaffAccessToken,
  getStaffRefreshToken,
  getStaffBranchId,
  getStaffPermissions,
  getStaffPosSessionId,
  saveStaffSession,
  type StaffLoginData,
} from '@/lib/staffAuth';
import { getStoredPosDeviceSession } from '@/lib/deviceSession';
import { clearAllBrowserSessions } from '@/lib/sessionReset';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
};

let refreshPromise: Promise<string | null> | null = null;

/** Silently renew staff access token. Never clears session — logout is click-only. */
export async function refreshStaffAccessToken(): Promise<string | null> {
  const refresh = getStaffRefreshToken();
  if (!refresh) return null;

  if (refreshPromise) return refreshPromise;

  refreshPromise = axios
    .post<{ access: string; refresh?: string }>(`${getApiBaseUrl()}/api/token/refresh/`, {
      refresh,
    })
    .then(({ data }) => {
      localStorage.setItem('staff_access', data.access);
      if (data.refresh) {
        localStorage.setItem('staff_refresh', data.refresh);
      }
      return data.access;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

export const staffHttp = axios.create({
  headers: { 'Content-Type': 'application/json' },
});

staffHttp.interceptors.request.use((config) => {
  const token = getStaffAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

staffHttp.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const parsed = getApiErrorMessage(error, '');
    if (parsed) error.message = parsed;

    const originalRequest = error.config as RetryConfig | undefined;
    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    const newAccess = await refreshStaffAccessToken();
    if (!newAccess) {
      // Do not auto-logout — staff must click Logout explicitly.
      return Promise.reject(error);
    }

    originalRequest.headers.Authorization = `Bearer ${newAccess}`;
    return staffHttp(originalRequest);
  },
);

function unwrap<T>(body: ApiEnvelope<T>): T {
  if (!body?.success) {
    throw new Error(String(body?.error || body?.message || 'Request failed'));
  }
  return body.data;
}

export async function staffLogin(
  username: string,
  password: string,
  restaurantSlug: string,
  branchCode: string,
): Promise<StaffLoginData> {
  const { data } = await axios.post<ApiEnvelope<StaffLoginData>>(
    `${getApiBaseUrl()}/api/auth/login/staff/`,
    {
      username,
      password,
      restaurant_slug: restaurantSlug,
      branch_code: branchCode,
    },
  );
  const payload = unwrap(data);
  saveStaffSession(payload);
  return payload;
}

export async function staffLogout() {
  const refresh = getStaffRefreshToken();
  const branchId = getStaffBranchId();
  const sessionId = getStaffPosSessionId() || getStoredPosDeviceSession()?.sessionId || null;
  const shouldReleasePos = Boolean(branchId && getStaffPermissions().pos);
  try {
    if (refresh) {
      await staffHttp.post('/api/auth/logout/', {
        refresh,
        ...(shouldReleasePos
          ? {
              release_pos_slot: true,
              branch_id: branchId,
              ...(sessionId ? { session_id: sessionId } : {}),
            }
          : {}),
      });
    } else if (shouldReleasePos && sessionId && branchId) {
      // Best-effort slot free when refresh is already gone.
      const { saasBillingApi } = await import('@/services/saasBillingApi');
      await saasBillingApi.releasePosSession({ branch_id: branchId, session_id: sessionId });
    }
  } catch {
    // ignore
  } finally {
    clearAllBrowserSessions();
  }
}
