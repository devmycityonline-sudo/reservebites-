import { Navigate, Outlet } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';

type AdminRequirePermissionProps = {
  permission: string;
};

const AdminRequirePermission = ({ permission }: AdminRequirePermissionProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  const allowed =
    user?.role === 'super_admin' ||
    user?.is_super_admin ||
    user?.permissions?.includes(permission);

  if (!allowed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4">
        <h1 className="text-2xl font-bold text-slate-800">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-500">
          You do not have permission to view this page.
        </p>
      </div>
    );
  }

  return <Outlet />;
};

export default AdminRequirePermission;
