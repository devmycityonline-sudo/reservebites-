import axios from 'axios';

import { getApiBaseUrl } from '@/lib/apiConfig';
import {
  getAccessToken,
  getAdminRefreshToken,
  getAdminUser,
  getOwnerRefreshToken,
  getOwnerUser,
  getPreferredSessionRole,
  saveAuth,
  type SessionRole,
} from '@/lib/auth';
import type { AuthUser } from '@/types/auth';

const refreshPromises = new Map<SessionRole, Promise<string | null>>();

const getRefreshTokenForRole = (role?: SessionRole) => {
  if (role === 'super_admin' || role === 'area_admin') return getAdminRefreshToken();
  if (role === 'restaurant_owner') return getOwnerRefreshToken();
  return getPreferredSessionRole() === 'super_admin' ? getAdminRefreshToken() : getOwnerRefreshToken();
};

const getUserForRole = (role?: SessionRole): AuthUser | null => {
  if (role === 'super_admin' || role === 'area_admin') return getAdminUser();
  if (role === 'restaurant_owner') return getOwnerUser();
  return getPreferredSessionRole() === 'super_admin' ? getAdminUser() : getOwnerUser();
};

/** Silently refresh the access token; returns null if refresh is unavailable. */
export async function refreshAccessToken(role?: SessionRole): Promise<string | null> {
  const effectiveRole = role ?? getPreferredSessionRole() ?? 'restaurant_owner';
  const refresh = getRefreshTokenForRole(effectiveRole);
  if (!refresh) {
    return null;
  }

  const existingPromise = refreshPromises.get(effectiveRole);
  if (existingPromise) {
    return existingPromise;
  }

  const refreshPromise = axios
    .post<{ access: string; refresh?: string }>(`${getApiBaseUrl()}/api/token/refresh/`, { refresh })
    .then(({ data }) => {
      const nextRefresh = data.refresh ?? refresh;
      const user = getUserForRole(effectiveRole);
      if (user) {
        saveAuth(data.access, nextRefresh, user);
      } else {
        if (effectiveRole === 'super_admin') {
          localStorage.setItem('rb_admin_access', data.access);
          localStorage.setItem('rb_admin_refresh', nextRefresh);
        } else {
          localStorage.setItem('rb_access', data.access);
          localStorage.setItem('rb_refresh', nextRefresh);
        }
      }
      return data.access;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromises.delete(effectiveRole);
    });

  refreshPromises.set(effectiveRole, refreshPromise);
  return refreshPromise;
}

export function getAuthorizationHeader(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
