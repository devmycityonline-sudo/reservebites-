import { Navigate, Outlet } from 'react-router-dom';

import { buildStaffLoginPath, getStaffBranchCode, getStaffRestaurantSlug, isStaffAuthenticated } from '@/lib/staffAuth';

const StaffRequireAuth = () => {
  if (!isStaffAuthenticated()) {
    const slug = getStaffRestaurantSlug();
    const code = getStaffBranchCode();
    if (slug && code) {
      return <Navigate to={buildStaffLoginPath(slug, code)} replace />;
    }
    return <Navigate to="/restaurant-staff/invalid" replace />;
  }
  return <Outlet />;
};

export default StaffRequireAuth;
