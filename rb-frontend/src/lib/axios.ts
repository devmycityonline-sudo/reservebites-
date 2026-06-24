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
import { getKioskToken, clearKioskSession } from '@/lib/kioskAuth';
import { refreshAccessToken } from '@/lib/tokenRefresh';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const api = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
<<<<<<< HEAD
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
  const role = pathname.startsWith('/admin') ? 'super_admin' : 'restaurant_owner';
  const token = getAccessToken(role);
=======
  const token = getAccessToken();
>>>>>>> e56fea3a16836a469464ce43b7c38c27ac296e38
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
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

<<<<<<< HEAD
    const role = pathname.startsWith('/admin') ? 'super_admin' : 'restaurant_owner';
=======
    const role = getPreferredSessionRole();
    if (!role) {
      return Promise.reject(error);
    }
>>>>>>> e56fea3a16836a469464ce43b7c38c27ac296e38
    const newAccessToken = await refreshAccessToken(role);

    if (newAccessToken) {
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    }

    return Promise.reject(error);
  },
);

export default api;