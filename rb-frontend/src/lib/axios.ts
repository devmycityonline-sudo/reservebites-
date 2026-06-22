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
import { refreshAccessToken } from '@/lib/tokenRefresh';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const api = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const pathname = window.location.pathname;
  const role = pathname.startsWith('/admin') ? 'super_admin' : 'restaurant_owner';
  const token = getAccessToken(role);
  if (token) config.headers.Authorization = `Bearer ${token}`;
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

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes('/token/refresh/')
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const pathname = window.location.pathname;
    const role = pathname.startsWith('/admin') ? 'super_admin' : 'restaurant_owner';
    const newAccessToken = await refreshAccessToken(role);

    if (newAccessToken) {
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    }

    return Promise.reject(error);
  },
);

export default api;