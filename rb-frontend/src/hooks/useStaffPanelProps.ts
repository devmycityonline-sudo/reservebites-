import { useMemo } from 'react';

import type { StaffPermissionMap } from '@/components/panel/AppPanelLayout';
import { useStaffPermission } from '@/contexts/StaffPermissionContext';

const PANEL_KEYS = [
  'live_orders',
  'menu_management',
  'table_management',
  'walkin_queue',
  'reservations',
  'takeaway_drive',
  'order_history',
  'inventory',
] as const;

export function useStaffPanelProps(pageTitle?: string) {
  const { canAccessPanelModule, restaurantName, branchName, staffName, logout } =
    useStaffPermission();

  const permissions = useMemo<StaffPermissionMap>(
    () =>
      Object.fromEntries(
        PANEL_KEYS.map((key) => [
          key,
          canAccessPanelModule(key) ? ['view', 'update'] : [],
        ]),
      ),
    [canAccessPanelModule],
  );

  return {
    role: 'restaurant_staff' as const,
    permissions,
    restaurantName: restaurantName ?? 'Restaurant',
    branchName: branchName ?? 'Branch',
    profileName: staffName ?? 'Staff',
    pageTitle,
    onLogout: () => void logout(),
  };
}
