import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getApiBaseUrl } from '@/lib/apiConfig';
import { getApiErrorMessage } from '@/lib/apiErrors';
import {
  clearStaffSession,
  getStaffAccessToken,
  getStaffRefreshToken,
  saveStaffSession,
  type StaffLoginData,
} from '@/lib/staffAuth';
import { clearAllBrowserSessions } from '@/lib/sessionReset';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
};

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
    const refresh = getStaffRefreshToken();
    if (!refresh) {
      clearStaffSession();
      return Promise.reject(error);
    }

    try {
      const { data } = await axios.post<{ access: string; refresh?: string }>(
        `${getApiBaseUrl()}/api/token/refresh/`,
        { refresh },
      );
      localStorage.setItem('staff_access', data.access);
      if (data.refresh) {
        localStorage.setItem('staff_refresh', data.refresh);
      }
      originalRequest.headers.Authorization = `Bearer ${data.access}`;
      return staffHttp(originalRequest);
    } catch {
      clearStaffSession();
      return Promise.reject(error);
    }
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
  try {
    if (refresh) {
      await staffHttp.post('/api/auth/logout/', { refresh });
    }
  } catch {
    // ignore
  } finally {
    clearAllBrowserSessions();
  }
}
