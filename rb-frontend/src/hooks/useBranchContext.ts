import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import {
  getStaffBranchId,
  getStaffRestaurantId,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { getActiveBranchId, getActiveRestaurantId } from '@/services/restaurantService';

const STAFF_ROLES = new Set(['restaurant_staff', 'kitchen_staff']);
export const BRANCH_CONTEXT_CHANGED_EVENT = 'rb-branch-context-changed';

export function useBranchContext() {
  const { user } = useAuth();
  const ownerPanel = useOwnerPanelContext(true);
  const [contextVersion, setContextVersion] = useState(0);

  useEffect(() => {
    const onContextChanged = () => setContextVersion((value) => value + 1);
    window.addEventListener(BRANCH_CONTEXT_CHANGED_EVENT, onContextChanged);
    window.addEventListener('storage', onContextChanged);
    return () => {
      window.removeEventListener(BRANCH_CONTEXT_CHANGED_EVENT, onContextChanged);
      window.removeEventListener('storage', onContextChanged);
    };
  }, []);

  return useMemo(() => {
    const pathname = window.location.pathname;
    const isOwnerPanel = pathname.startsWith('/restaurant-panel');

    if (!isOwnerPanel && isStaffAuthenticated()) {
      return {
        restaurantId: getStaffRestaurantId(),
        branchId: getStaffBranchId(),
        isOwner: false,
        isStaff: true,
        user,
      };
    }

    const isStaff = user ? STAFF_ROLES.has(user.role) : false;
    const isOwner = user?.role === 'restaurant_owner';

    if (isStaff) {
      if (user) {
        const restaurantId = user.restaurant?.id ?? null;
        const branchId =
          user.branch?.id ?? (user.branches?.length === 1 ? user.branches[0].id : null);

        return {
          restaurantId,
          branchId,
          isOwner: false,
          isStaff: true,
          user,
        };
      }
    }

    if (isOwner && isOwnerPanel && ownerPanel) {
      return {
        restaurantId: ownerPanel.restaurantId,
        branchId: ownerPanel.branchId,
        isOwner: true,
        isStaff: false,
        user,
      };
    }

    if (isOwner) {
      return {
        restaurantId: getActiveRestaurantId(),
        branchId: getActiveBranchId(),
        isOwner: true,
        isStaff: false,
        user,
      };
    }

    return {
      restaurantId: getActiveRestaurantId(),
      branchId: getActiveBranchId(),
      isOwner: false,
      isStaff: false,
      user,
    };
  }, [user, ownerPanel, contextVersion]);
}

export function useRole() {
  const { user } = useAuth();
  return useMemo(
    () => ({
      role: user?.role ?? null,
      isOwner: user?.role === 'restaurant_owner',
      isStaff: user ? STAFF_ROLES.has(user.role) : false,
      user,
    }),
    [user],
  );
}
