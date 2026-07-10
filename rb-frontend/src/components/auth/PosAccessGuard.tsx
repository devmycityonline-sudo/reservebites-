import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';
import PosAccessDenied from '@/components/auth/PosAccessDenied';
import {
  buildStaffLoginPath,
  getStaffBranchCode,
  getStaffPermissions,
  getStaffRestaurantSlug,
  isStaffAuthenticated,
} from '@/lib/staffAuth';

type PosAccessGuardProps = {
  children: ReactNode;
};

const PosAccessGuard = ({ children }: PosAccessGuardProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isStaffAuthenticated()) {
    if (!getStaffPermissions().pos) {
      return <PosAccessDenied />;
    }
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (isAuthenticated && user?.role === 'restaurant_owner') {
    return <>{children}</>;
  }

  return (
    <Navigate
      to={buildStaffLoginPath(getStaffRestaurantSlug(), getStaffBranchCode())}
      replace
    />
  );
};

export default PosAccessGuard;
