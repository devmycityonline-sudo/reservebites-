import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';

import api from '@/lib/axios';
import {
  clearAuth,
  getAdminRefreshToken,
  getAdminUser,
  getAdminAccessToken,
  getCustomerAccessToken,
  getCustomerRefreshToken,
  getDeliveryAgentAccessToken,
  getDeliveryAgentRefreshToken,
  getOwnerAccessToken,
  getOwnerRefreshToken,
  isAdminPath,
  isAdminPanelRole,
  isDeliveryAgentPath,
  isOwnerPortalPath,
  getPreferredSessionRole,
  resolveIdentity,
  type ActivePortalRole,
  saveAuth,
  type SessionRole,
  AUTH_SESSION_EXPIRED_EVENT,
} from '@/lib/auth';

/** Tokens for the portal bucket matching this user role (used when persisting setUser). */
function getSessionTokensForUser(nextUser: AuthUser): {
  access: string | null;
  refresh: string | null;
} {
  if (isAdminPanelRole(nextUser.role)) {
    return { access: getAdminAccessToken(), refresh: getAdminRefreshToken() };
  }
  if (nextUser.role === 'restaurant_owner') {
    return { access: getOwnerAccessToken(), refresh: getOwnerRefreshToken() };
  }
  if (nextUser.role === 'delivery_agent') {
    return {
      access: getDeliveryAgentAccessToken(),
      refresh: getDeliveryAgentRefreshToken(),
    };
  }
  if (nextUser.role === 'customer') {
    return { access: getCustomerAccessToken(), refresh: getCustomerRefreshToken() };
  }
  return { access: null, refresh: null };
}
import { clearAllBrowserSessions } from '@/lib/sessionReset';
import { refreshAccessToken } from '@/lib/tokenRefresh';
import { isKioskRoute } from '@/lib/kioskAuth';
import type { AuthUser } from '@/types/auth';

type AuthContextValue = {
  user: AuthUser | null;
  activeRole: ActivePortalRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (access: string, refresh: string, user: AuthUser) => void;
  logout: (redirectTo?: string, roleOverride?: SessionRole) => Promise<void>;
  logoutRoleStayOnPage: (role: SessionRole) => Promise<void>;
  logoutAll: () => void;
  setUser: (user: AuthUser | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Refresh before access tokens expire (default access lifetime = 15m). */
const ACCESS_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [identityVersion, setIdentityVersion] = useState(0);

  const { user, activeRole } = useMemo(() => {
    if (isKioskRoute(location.pathname)) {
      return { user: null, activeRole: null as ActivePortalRole | null };
    }
    const identity = resolveIdentity(location.pathname);
    return { user: identity.user, activeRole: identity.role };
  }, [location.pathname, identityVersion]);

  const isLoading = false;

  useEffect(() => {
    const path = location.pathname;

    const refreshForPath = () => {
      if (isKioskRoute(path)) {
        return;
      }

      if (isAdminPath(path)) {
        if (getAdminRefreshToken()) {
          const adminUser = getAdminUser();
          void refreshAccessToken((adminUser?.role as SessionRole) ?? 'super_admin', {
            expireOnFailure: true,
          });
        }
        return;
      }

      if (isOwnerPortalPath(path)) {
        if (getOwnerRefreshToken()) {
          void refreshAccessToken('restaurant_owner', { expireOnFailure: true });
        }
        return;
      }

      if (isDeliveryAgentPath(path)) {
        if (getDeliveryAgentRefreshToken()) {
          void refreshAccessToken('delivery_agent', { expireOnFailure: true });
        }
        return;
      }

      if (getCustomerRefreshToken()) {
        void refreshAccessToken('customer', { expireOnFailure: true });
      }
    };

    refreshForPath();

    const interval = window.setInterval(refreshForPath, ACCESS_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [location.pathname]);

  useEffect(() => {
    const onExpired = () => setIdentityVersion((prev) => prev + 1);
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const setUser = useCallback(
    (nextUser: AuthUser | null) => {
      if (!nextUser) {
        const role = getPreferredSessionRole() ?? user?.role;
        if (role) clearAuth(role);
        queryClient.clear();
        setIdentityVersion((prev) => prev + 1);
        return;
      }

      // Persist for every portal role (customer included). Auth user is read from
      // localStorage via resolveIdentity — without saveAuth, updates appear lost.
      const { access, refresh } = getSessionTokensForUser(nextUser);
      if (access && refresh) {
        saveAuth(access, refresh, nextUser);
      }
      setIdentityVersion((prev) => prev + 1);
    },
    [user?.role, queryClient],
  );

  const login = useCallback(
    (access: string, refresh: string, nextUser: AuthUser) => {
      // Force single-session: wipe every other portal / staff / kiosk session first.
      clearAllBrowserSessions();
      saveAuth(access, refresh, nextUser);
      queryClient.clear();
      setIdentityVersion((prev) => prev + 1);
    },
    [queryClient],
  );

  const logout = useCallback(
    async (redirectTo?: string, roleOverride?: SessionRole) => {
      const pathRole = getPreferredSessionRole();
      const role: SessionRole =
        roleOverride ?? pathRole ?? (user?.role as SessionRole | undefined) ?? 'customer';

      const refresh =
        role === 'super_admin' || role === 'area_admin'
          ? getAdminRefreshToken()
          : role === 'restaurant_owner'
            ? getOwnerRefreshToken()
            : role === 'delivery_agent'
              ? getDeliveryAgentRefreshToken()
              : getCustomerRefreshToken();

      const destination =
        redirectTo ??
        (role === 'restaurant_owner'
          ? '/restaurant'
          : role === 'delivery_agent'
            ? '/delivery-agent/login'
            : role === 'customer'
              ? '/'
              : '/admin/login');

      try {
        if (refresh) {
          await api.post('/api/auth/logout/', { refresh });
        }
      } catch {
        // ignore
      } finally {
        clearAllBrowserSessions();
        queryClient.clear();
        setIdentityVersion((prev) => prev + 1);
        navigate(destination);
      }
    },
    [navigate, user, queryClient],
  );

  const logoutRoleStayOnPage = useCallback(
    async (role: SessionRole) => {
      const refresh =
        role === 'super_admin' || role === 'area_admin'
          ? getAdminRefreshToken()
          : role === 'restaurant_owner'
            ? getOwnerRefreshToken()
            : role === 'delivery_agent'
              ? getDeliveryAgentRefreshToken()
              : getCustomerRefreshToken();

      try {
        if (refresh) {
          await api.post('/api/auth/logout/', { refresh });
        }
      } catch {
        // ignore
      } finally {
        clearAllBrowserSessions();
        queryClient.clear();
        setIdentityVersion((prev) => prev + 1);
      }
    },
    [queryClient],
  );

  const logoutAll = useCallback(() => {
    clearAllBrowserSessions();
    queryClient.clear();
    setIdentityVersion((prev) => prev + 1);
    navigate('/');
  }, [navigate, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      activeRole,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      logout,
      logoutRoleStayOnPage,
      logoutAll,
      setUser,
    }),
    [user, activeRole, isLoading, login, logout, logoutRoleStayOnPage, logoutAll, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
