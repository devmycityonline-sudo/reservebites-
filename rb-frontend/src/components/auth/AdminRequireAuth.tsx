import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import { getAdminAccessToken, getAdminUser } from '@/lib/auth';

const isAdminRole = (role?: string) => role === 'super_admin' || role === 'area_admin';

const AdminRequireAuth = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();
  const storedAdmin = getAdminUser();
  const hasAdminSession = Boolean(getAdminAccessToken() && storedAdmin && isAdminRole(storedAdmin.role));
  const adminUser = user && isAdminRole(user.role) ? user : storedAdmin;

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!hasAdminSession && !isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  if (!adminUser || !isAdminRole(adminUser.role)) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
};

export default AdminRequireAuth;