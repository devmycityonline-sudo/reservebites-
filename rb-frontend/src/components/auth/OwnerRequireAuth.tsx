import { Navigate, Outlet } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';

const OwnerRequireAuth = () => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== 'restaurant_owner') {
    return <Navigate to="/restaurant/login" replace />;
  }

  return <Outlet />;
};

export default OwnerRequireAuth;
