import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';



import api from '@/lib/axios';

import { clearActiveRestaurantAndBranch } from '@/services/restaurantService';

import {

  clearAuth,

  getAdminRefreshToken,

  getAdminUser,

  getAdminAccessToken,

  getCustomerRefreshToken,

  getDeliveryAgentRefreshToken,

  getOwnerRefreshToken,

  isAdminPath,

  isAdminPanelRole,

  isDeliveryAgentPath,

  isOwnerPortalPath,

  getPreferredSessionRole,
  logoutAll as clearAllAuthSessions,
  resolveIdentity,
  type ActivePortalRole,

  saveAuth,

  type SessionRole,

} from '@/lib/auth';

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



export const AuthProvider = ({ children }: { children: React.ReactNode }) => {

  const location = useLocation();

  const navigate = useNavigate();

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

          void refreshAccessToken((adminUser?.role as SessionRole) ?? 'super_admin');

        }

        return;

      }

      if (isOwnerPortalPath(path)) {

        if (getOwnerRefreshToken()) {

          void refreshAccessToken('restaurant_owner');

        }

        return;

      }

      if (isDeliveryAgentPath(path)) {

        if (getDeliveryAgentRefreshToken()) {

          void refreshAccessToken('delivery_agent');

        }

        return;

      }

      if (getCustomerRefreshToken()) {

        void refreshAccessToken('customer');

      }

    };



    refreshForPath();



    const interval = window.setInterval(refreshForPath, 6 * 60 * 60 * 1000);

    return () => window.clearInterval(interval);

  }, [location.pathname]);



  const setUser = useCallback((nextUser: AuthUser | null) => {
    if (!nextUser) {

      const role = getPreferredSessionRole() ?? user?.role;

      if (role) clearAuth(role);
      setIdentityVersion((prev) => prev + 1);
      return;
    }

    if (isAdminPanelRole(nextUser.role)) {
      const access = getAdminAccessToken();
      const refresh = getAdminRefreshToken();
      if (access && refresh) {
        saveAuth(access, refresh, nextUser);
      }
    }
    setIdentityVersion((prev) => prev + 1);
  }, [user?.role]);



  const login = useCallback((access: string, refresh: string, nextUser: AuthUser) => {

    saveAuth(access, refresh, nextUser);

    setIdentityVersion((prev) => prev + 1);
  }, []);



  const logout = useCallback(async (redirectTo?: string, roleOverride?: SessionRole) => {

    const pathRole = getPreferredSessionRole();

    const role: SessionRole =

      roleOverride ??

      pathRole ?? (user?.role as SessionRole | undefined) ?? 'customer';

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

      if (role === 'restaurant_owner') {
        clearActiveRestaurantAndBranch();
      }

      clearAuth(role);
      setIdentityVersion((prev) => prev + 1);

      navigate(destination);

    }

  }, [navigate, user]);

  const logoutRoleStayOnPage = useCallback(async (role: SessionRole) => {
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
      if (role === 'restaurant_owner') {
        clearActiveRestaurantAndBranch();
      }
      clearAuth(role);
      // Force auth context to re-resolve identity for the current pathname.
      setIdentityVersion((prev) => prev + 1);
    }
  }, []);

  const logoutAll = useCallback(() => {
    clearAllAuthSessions();
    clearActiveRestaurantAndBranch();
    setIdentityVersion((prev) => prev + 1);
    navigate('/');
  }, [navigate]);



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

