import { Navigate, Outlet } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';

const isAdminRole = (role?: string) => role === 'super_admin' || role === 'area_admin';

const AdminRequireAuth = () => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated || !isAdminRole(user?.role)) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};

export default AdminRequireAuth;