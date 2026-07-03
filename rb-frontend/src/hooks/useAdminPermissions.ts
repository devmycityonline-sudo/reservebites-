import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/context/AuthContext';
import {
  getAdminAccessToken,
  getAdminUser,
  isAdminPanelRole,
  isSuperAdminRole,
} from '@/lib/auth';
import { adminPlatformApi } from '@/services/adminPlatformService';

export const useAdminPermissions = () => {
  const { user, isAuthenticated, setUser } = useAuth();
  const storedAdmin = getAdminUser();
  const adminUser = user && isAdminPanelRole(user.role) ? user : storedAdmin;
  const hasAdminSession = Boolean(getAdminAccessToken() && adminUser);

  const query = useQuery({
    queryKey: ['admin-permissions-me', adminUser?.id],
    queryFn: async () => {
      const { data } = await adminPlatformApi.permissionsMe();
      const current = (user && isAdminPanelRole(user.role) ? user : null) ?? getAdminUser();
      if (current) {
        setUser({
          ...current,
          permissions: data.permissions,
          is_super_admin: data.is_super_admin,
          role: data.is_super_admin ? 'super_admin' : current.role,
        });
      }
      return data;
    },
    enabled: (isAuthenticated || hasAdminSession) && hasAdminSession,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const permissions = user?.permissions ?? query.data?.permissions ?? storedAdmin?.permissions ?? [];

  // Server is source of truth — super_admin always bypasses permission checks.
  const isSuperAdmin =
    query.data?.is_super_admin === true ||
    isSuperAdminRole(user?.role, user?.is_super_admin) ||
    isSuperAdminRole(storedAdmin?.role, storedAdmin?.is_super_admin);

  const hasPermission = (codename: string) =>
    Boolean(isSuperAdmin || permissions.includes(codename));

  const isAreaAdmin =
    !isSuperAdmin &&
    (user?.role === 'area_admin' || storedAdmin?.role === 'area_admin');

  return {
    permissions,
    isSuperAdmin,
    isAreaAdmin,
    hasPermission,
    isLoading: hasAdminSession && query.isLoading && !query.data,
  };
};
