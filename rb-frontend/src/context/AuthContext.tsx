import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import api from '@/lib/axios';
import {
  clearAuth,
  getAdminRefreshToken,
  getOwnerRefreshToken,
  getRefreshToken,
  getUser,
  saveAuth,
  getAdminUser,
  getOwnerUser,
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
    const { pathname } = location;
    let currentUser: AuthUser | null = null;

    if (pathname.startsWith('/admin')) {
      currentUser = getAdminUser();
    } else if (
      pathname.startsWith('/restaurant-staff') ||
      pathname.startsWith('/restaurant') ||
      pathname.startsWith('/restaurant-panel')
    ) {
      currentUser = getOwnerUser();
    } else {
      currentUser = getOwnerUser();
    }

    setUserState(currentUser);
    setIsLoading(false);
  }, [location.pathname]);

  useEffect(() => {
    const ownerRefresh = getOwnerRefreshToken();
    const adminRefresh = getAdminRefreshToken();
    if (!ownerRefresh && !adminRefresh) return;

    if (ownerRefresh) {
      void refreshAccessToken('restaurant_owner');
    }
    if (adminRefresh) {
      const adminUser = getAdminUser();
      void refreshAccessToken((adminUser?.role as SessionRole) ?? 'super_admin');
    }

    const interval = window.setInterval(() => {
      if (getOwnerRefreshToken()) {
        void refreshAccessToken('restaurant_owner');
      }
      if (getAdminRefreshToken()) {
        const adminUser = getAdminUser();
        void refreshAccessToken((adminUser?.role as SessionRole) ?? 'super_admin');
      }
    }, 6 * 60 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, []);

  const setUser = useCallback((nextUser: AuthUser | null) => {
    setUserState(nextUser);
    if (!nextUser) {
      clearAuth(user?.role);
    }
  }, [user?.role]);

  const login = useCallback((access: string, refresh: string, nextUser: AuthUser) => {
    saveAuth(access, refresh, nextUser);
    setUserState(nextUser);
  }, []);

  const logout = useCallback(async (redirectTo?: string) => {
    const role = user?.role;
    const refresh =
      role === 'super_admin' || role === 'area_admin'
        ? getAdminRefreshToken()
        : getOwnerRefreshToken();
    const destination = redirectTo ?? (role === 'restaurant_owner' ? '/restaurant' : '/');
    try {
      if (refresh) {
        await api.post('/api/auth/logout/', { refresh });
      }
    } catch {
      // ignore
    } finally {
      clearAuth(role);  // only clears that role's tokens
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
