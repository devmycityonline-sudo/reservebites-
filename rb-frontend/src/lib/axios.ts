// import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

// import { getApiBaseUrl } from '@/lib/apiConfig';
// import { getAccessToken, getPreferredSessionRole } from '@/lib/auth';
// import { refreshAccessToken } from '@/lib/tokenRefresh';

// const api = axios.create({
//   headers: {
//     'Content-Type': 'application/json',
//   },
// });

// api.interceptors.response.use(
//   (response) => response,
//   async (error: AxiosError) => {
//     const originalRequest = error.config as RetryConfig | undefined;
//     const status = error.response?.status;

//     if (
//       status !== 401 ||
//       !originalRequest ||
//       originalRequest._retry ||
//       originalRequest.url?.includes('/token/refresh/')
//     ) {
//       return Promise.reject(error);
//     }

//     originalRequest._retry = true;

//     // Determine role from current path — never cross-contaminate
//     const pathname = window.location.pathname;
//     const role = pathname.startsWith('/admin') ? 'super_admin' : 'restaurant_owner';
//     const newAccessToken = await refreshAccessToken(role); // ← pass role explicitly

//     if (newAccessToken) {
//       originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
//       return api(originalRequest);
//     }

//     return Promise.reject(error);
//   },
// );

// type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };
// api.interceptors.response.use(
//   (response) => response,
//   async (error: AxiosError) => {
//     const originalRequest = error.config as RetryConfig | undefined;
//     const status = error.response?.status;

//     if (
//       status !== 401 ||
//       !originalRequest ||
//       originalRequest._retry ||
//       originalRequest.url?.includes('/token/refresh/')
//     ) {
//       return Promise.reject(error);
//     }

//     originalRequest._retry = true;
//     const newAccessToken = await refreshAccessToken();

//     if (newAccessToken) {
//       originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
//       return api(originalRequest);
//     }

//     return Promise.reject(error);
//   },
// );

// export default api;



import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getApiErrorMessage } from '@/lib/apiErrors';
import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken, getPreferredSessionRole } from '@/lib/auth';
import { getStaffAccessToken } from '@/lib/staffAuth';
import { getStoredPosDeviceSession } from '@/lib/deviceSession';
import { getKioskToken, clearKioskSession } from '@/lib/kioskAuth';
import { refreshAccessToken } from '@/lib/tokenRefresh';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

function withTrailingSlash(url: string): string {
  const [path, query] = url.split('?');
  if (!path.startsWith('/api/') || path.endsWith('/')) {
    return url;
  }
  return query ? `${path}/?${query}` : `${path}/`;
}

const api = axios.create();

api.interceptors.request.use((config) => {
  if (typeof config.url === 'string') {
    config.url = withTrailingSlash(config.url);
  }
  const pathname = window.location.pathname;
  if (pathname.startsWith('/kiosk')) {
    const kioskToken = getKioskToken();
    const isActivate = config.url?.includes('/kiosk/activate');
    if (kioskToken && !isActivate) {
      config.headers.Authorization = `Bearer ${kioskToken}`;
    } else {
      delete config.headers.Authorization;
    }
    return config;
  }
  const isStaffLoginPage =
    /^\/restaurant-staff\/[^/]+\/[^/]+\/login\/?$/.test(pathname) ||
    pathname === '/restaurant-staff/invalid';
  if (pathname.startsWith('/restaurant-staff') && !isStaffLoginPage) {
    const staffToken = getStaffAccessToken();
    if (staffToken) {
      config.headers.Authorization = `Bearer ${staffToken}`;
      return config;
    }
  }
  if (pathname === '/pos' || pathname.startsWith('/pos/')) {
    const staffToken = getStaffAccessToken();
    if (staffToken) {
      config.headers.Authorization = `Bearer ${staffToken}`;
    }
    const deviceSession = getStoredPosDeviceSession();
    if (deviceSession?.sessionId) {
      config.headers['X-Device-Session-Id'] = deviceSession.sessionId;
    }
    if (!staffToken) {
      const token = getAccessToken();
      if (token) config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  }
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.data instanceof FormData) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
      config.headers.delete('content-type');
    } else {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
    }
  } else if (
    config.data !== undefined &&
    config.data !== null &&
    typeof config.data !== 'string' &&
    !ArrayBuffer.isView(config.data)
  ) {
    if (typeof config.headers.set === 'function') {
      config.headers.set('Content-Type', 'application/json');
    } else {
      config.headers['Content-Type'] = 'application/json';
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const parsed = getApiErrorMessage(error, '');
    if (parsed) {
      error.message = parsed;
    }

    const originalRequest = error.config as RetryConfig | undefined;
    const status = error.response?.status;

    const pathname = window.location.pathname;
    if (pathname.startsWith('/kiosk')) {
      if (status === 401) {
        clearKioskSession();
        if (!pathname.startsWith('/kiosk/setup')) {
          window.location.replace('/kiosk/setup');
        }
        return Promise.reject(error);
      }
      return Promise.reject(error);
    }

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes('/token/refresh/')
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const isStaffLoginPage =
      /^\/restaurant-staff\/[^/]+\/[^/]+\/login\/?$/.test(pathname) ||
      pathname === '/restaurant-staff/invalid';
    const isStaffContext =
      (pathname.startsWith('/restaurant-staff') && !isStaffLoginPage) ||
      pathname === '/pos' ||
      pathname.startsWith('/pos/');

    if (isStaffContext && getStaffAccessToken()) {
      // Staff sessions are click-logout only — never wipe tokens on 401.
      const { refreshStaffAccessToken } = await import('@/lib/staffHttp');
      const newAccess = await refreshStaffAccessToken();
      if (newAccess) {
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      }
      return Promise.reject(error);
    }

    const role = getPreferredSessionRole();
    if (!role) {
      return Promise.reject(error);
    }
    const newAccessToken = await refreshAccessToken(role);

    if (newAccessToken) {
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    }

    return Promise.reject(error);
  },
);

export default api;