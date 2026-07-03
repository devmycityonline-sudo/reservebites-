import { Navigate, Outlet } from 'react-router-dom';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { getAdminUser, isSuperAdminRole } from '@/lib/auth';

type AdminRequirePermissionProps = {
  permission: string;
};

const AdminRequirePermission = ({ permission }: AdminRequirePermissionProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { hasPermission, isSuperAdmin, isAreaAdmin, isLoading: permsLoading } =
    useAdminPermissions();

  const storedAdmin = getAdminUser();
  const localSuperAdmin = isSuperAdminRole(user?.role, user?.is_super_admin)
    || isSuperAdminRole(storedAdmin?.role, storedAdmin?.is_super_admin);

  if (isLoading || (permsLoading && !localSuperAdmin)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  if (isSuperAdmin || localSuperAdmin || hasPermission(permission)) {
    return <Outlet />;
  }

  return (
    <AdminPanelLayout>
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
        <h1 className="text-2xl font-bold text-slate-800">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-500">
          You do not have permission to view this page.
        </p>
        {isAreaAdmin ? (
          <p className="mt-1 text-xs text-slate-400">
            Area admins need the &quot;{permission}&quot; permission assigned to their role.
          </p>
        ) : null}
      </div>
    </AdminPanelLayout>
  );
};

export default AdminRequirePermission;
