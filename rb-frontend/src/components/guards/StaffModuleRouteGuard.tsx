import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useStaffPermission } from '@/contexts/StaffPermissionContext';
import type { StaffPermissions } from '@/lib/staffAuth';

const ROUTE_PERMISSIONS: Record<string, keyof StaffPermissions> = {
  '/restaurant-staff/live-orders': 'kds',
  '/restaurant-staff/menu': 'menu',
  '/restaurant-staff/tables': 'tables',
  '/restaurant-staff/walkin': 'tables',
  '/restaurant-staff/reservations': 'reservations',
  '/restaurant-staff/takeaway': 'takeaway',
  '/restaurant-staff/orders': 'orders',
  '/restaurant-staff/inventory': 'inventory',
};

const StaffModuleRouteGuard = () => {
  const { pathname } = useLocation();
  const { canAccess } = useStaffPermission();

  if (pathname === '/restaurant-staff') {
    return <Outlet />;
  }

  const permission = ROUTE_PERMISSIONS[pathname];
  if (permission && !canAccess(permission)) {
    return <Navigate to="/restaurant-staff" replace />;
  }

  return <Outlet />;
};

export default StaffModuleRouteGuard;
