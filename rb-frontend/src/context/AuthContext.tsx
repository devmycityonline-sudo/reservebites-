import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';



import api from '@/lib/axios';

import { clearActiveRestaurantAndBranch } from '@/services/restaurantService';

import {

  clearAuth,

  getAdminRefreshToken,

  getAdminUser,

  getCustomerRefreshToken,

  getDeliveryAgentRefreshToken,

  getOwnerRefreshToken,

  getUser,

  isAdminPath,

  isDeliveryAgentPath,

  isOwnerPortalPath,

  getPreferredSessionRole,

  saveAuth,

  type SessionRole,

} from '@/lib/auth';

import { refreshAccessToken } from '@/lib/tokenRefresh';

import type { AuthUser } from '@/types/auth';



type AuthContextValue = {

  user: AuthUser | null;

  isAuthenticated: boolean;

  isLoading: boolean;

  login: (access: string, refresh: string, user: AuthUser) => void;

  logout: (redirectTo?: string) => Promise<void>;

  setUser: (user: AuthUser | null) => void;

};



const AuthContext = createContext<AuthContextValue | null>(null);



export const AuthProvider = ({ children }: { children: React.ReactNode }) => {

  const location = useLocation();

  const navigate = useNavigate();

  const [user, setUserState] = useState<AuthUser | null>(null);

  const [isLoading, setIsLoading] = useState(true);



  useEffect(() => {

    setUserState(getUser());

    setIsLoading(false);

  }, [location.pathname]);



  useEffect(() => {
    const path = location.pathname;

    const refreshForPath = () => {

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

    setUserState(nextUser);

    if (!nextUser) {

      const role = getPreferredSessionRole() ?? user?.role;

      if (role) clearAuth(role);

    }

  }, [user?.role]);



  const login = useCallback((access: string, refresh: string, nextUser: AuthUser) => {

    saveAuth(access, refresh, nextUser);

    setUserState(nextUser);

  }, []);



  const logout = useCallback(async (redirectTo?: string) => {

    const pathRole = getPreferredSessionRole();

    const role: SessionRole =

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

          ? '/delivery/login'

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

      setUserState(null);

      navigate(destination);

    }

  }, [navigate, user]);



  const value = useMemo<AuthContextValue>(

    () => ({

      user,

      isAuthenticated: Boolean(user),

      isLoading,

      login,

      logout,

      setUser,

    }),

    [user, isLoading, login, logout, setUser],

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

