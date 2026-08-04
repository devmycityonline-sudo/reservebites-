import axios from 'axios';

import { getApiBaseUrl } from '@/lib/apiConfig';
import {
  getAccessToken,
  getAdminRefreshToken,
  getAdminUser,
  getCustomerRefreshToken,
  getCustomerUser,
  getDeliveryAgentRefreshToken,
  getDeliveryAgentUser,
  getOwnerRefreshToken,
  getOwnerUser,
  getPreferredSessionRole,
  expireAuthSession,
  saveAuth,
  type SessionRole,
} from '@/lib/auth';
import type { AuthUser } from '@/types/auth';

const refreshPromises = new Map<SessionRole, Promise<string | null>>();

const getRefreshTokenForRole = (role?: SessionRole) => {
  if (role === 'super_admin' || role === 'area_admin') return getAdminRefreshToken();
  if (role === 'restaurant_owner') return getOwnerRefreshToken();
  if (role === 'delivery_agent') return getDeliveryAgentRefreshToken();
  if (role === 'customer') return getCustomerRefreshToken();
  return null;
};

const getUserForRole = (role?: SessionRole): AuthUser | null => {
  if (role === 'super_admin' || role === 'area_admin') return getAdminUser();
  if (role === 'restaurant_owner') return getOwnerUser();
  if (role === 'delivery_agent') return getDeliveryAgentUser();
  if (role === 'customer') return getCustomerUser();
  return null;
};

const storageKeysForRole = (role: SessionRole) => {
  if (role === 'super_admin' || role === 'area_admin') {
    return { access: 'rb_admin_access', refresh: 'rb_admin_refresh' };
  }
  if (role === 'customer') {
    return { access: 'rb_customer_access', refresh: 'rb_customer_refresh' };
  }
  if (role === 'delivery_agent') {
    return { access: 'rb_delivery_access', refresh: 'rb_delivery_refresh' };
  }
  return { access: 'rb_access', refresh: 'rb_refresh' };
};

/** Silently refresh the access token; returns null if refresh is unavailable. */
export async function refreshAccessToken(
  role?: SessionRole,
  options: { expireOnFailure?: boolean } = {},
): Promise<string | null> {
  const effectiveRole = role ?? getPreferredSessionRole();
  if (!effectiveRole) return null;

  const refresh = getRefreshTokenForRole(effectiveRole);
  if (!refresh) {
    return null;
  }

  const existingPromise = refreshPromises.get(effectiveRole);
  if (existingPromise) {
    return existingPromise;
  }

  const expireOnFailure = options.expireOnFailure ?? false;

  const refreshPromise = axios
    .post<{ access: string; refresh?: string }>(`${getApiBaseUrl()}/api/token/refresh/`, { refresh })
    .then(({ data }) => {
      const nextRefresh = data.refresh ?? refresh;
      const user = getUserForRole(effectiveRole);
      if (user) {
        saveAuth(data.access, nextRefresh, user);
      } else {
        const keys = storageKeysForRole(effectiveRole);
        localStorage.setItem(keys.access, data.access);
        localStorage.setItem(keys.refresh, nextRefresh);
      }
      return data.access;
    })
    .catch(() => {
      if (expireOnFailure) {
        // Don't hard-redirect from proactive background refresh — let the
        // axios 401 interceptor redirect once a real request fails.
        expireAuthSession(effectiveRole, { redirect: false });
      }
      return null;
    })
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
