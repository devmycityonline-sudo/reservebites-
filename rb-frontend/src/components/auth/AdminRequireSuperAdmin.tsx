import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { getAdminUser } from '@/lib/auth';

const AdminRequireSuperAdmin = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { isSuperAdmin, isLoading: permsLoading } = useAdminPermissions();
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

  if (isSuperAdmin) {
    return <Outlet />;
  }

  if (storedRole === 'area_admin') {
    return <Navigate to="/admin/restaurants/pending" replace />;
  }

  return <Navigate to="/admin/login" replace state={{ from: location }} />;
};

export default AdminRequireSuperAdmin;
