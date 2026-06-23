import { useMemo } from 'react';

import { getUser } from '@/lib/auth';
import { getActiveBranchId, getActiveRestaurantId } from '@/services/restaurantService';

const STAFF_ROLES = new Set(['restaurant_staff', 'kitchen_staff']);

export function useBranchContext() {
  const user = getUser();

  return useMemo(() => {
    const isStaff = user ? STAFF_ROLES.has(user.role) : false;
    const isOwner = user?.role === 'restaurant_owner';

    if (isStaff && user?.restaurant?.id && user?.branch?.id) {
      return {
        restaurantId: user.restaurant.id,
        branchId: user.branch.id,
        isOwner: false,
        isStaff: true,
        user,
      };
    }

    return {
      restaurantId: getActiveRestaurantId(),
      branchId: getActiveBranchId(),
      isOwner: Boolean(isOwner),
      isStaff: Boolean(isStaff),
      user,
    };
  }, [user]);
}

export function useRole() {
  const user = getUser();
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
