import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { getAdminUser } from '@/lib/auth';

/** Area-admin regional dashboard only. Super admins go to the platform dashboard. */
const AdminRequireAreaAdmin = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { isSuperAdmin, isAreaAdmin, isLoading: permsLoading } = useAdminPermissions();
  const location = useLocation();
  const storedRole = user?.role ?? getAdminUser()?.role;

  if (isLoading || permsLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  if (isSuperAdmin || storedRole === 'super_admin') {
    return <Navigate to="/admin" replace />;
  }

  if (isAreaAdmin || storedRole === 'area_admin') {
    return <Outlet />;
  }

  return <Navigate to="/admin/login" replace state={{ from: location }} />;
};

export default AdminRequireAreaAdmin;
