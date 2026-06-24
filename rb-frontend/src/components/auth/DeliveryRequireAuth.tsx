import { Navigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';

type DeliveryRequireAuthProps = {
  children: React.ReactNode;
};

const DeliveryRequireAuth = ({ children }: DeliveryRequireAuthProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== 'delivery_agent') {
    return <Navigate to="/delivery-agent/login" replace />;
  }

  return <>{children}</>;
};

export default DeliveryRequireAuth;
