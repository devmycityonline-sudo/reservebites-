import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/context/AuthContext';
import { adminPlatformApi } from '@/services/adminPlatformService';

export const useAdminPermissions = () => {
  const { user, isAuthenticated, setUser } = useAuth();

  const query = useQuery({
    queryKey: ['admin-permissions-me'],
    queryFn: async () => {
      const { data } = await adminPlatformApi.permissionsMe();
      if (user) {
        setUser({
          ...user,
          permissions: data.permissions,
          is_super_admin: data.is_super_admin,
        });
      }
      return data;
    },
    enabled:
      isAuthenticated &&
      (user?.role === 'super_admin' || user?.role === 'area_admin') &&
      !user?.permissions?.length,
    staleTime: 5 * 60 * 1000,
  });

  const permissions = user?.permissions ?? query.data?.permissions ?? [];
  const isSuperAdmin =
    user?.role === 'super_admin' || user?.is_super_admin || query.data?.is_super_admin;

  const hasPermission = (codename: string) =>
    Boolean(isSuperAdmin || permissions.includes(codename));

  return { permissions, isSuperAdmin, hasPermission, isLoading: query.isLoading };
};
