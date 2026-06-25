import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getStaffBranchId,
  getStaffHasAllBranches,
  getStaffRestaurantId,
  isStaffAuthenticated,
  setStaffActiveBranch,
  STAFF_BRANCH_CHANGED_EVENT,
} from '@/lib/staffAuth';
import { listStaffBranches, type StaffBranch } from '@/services/staffBranchesApi';

export type StaffBranchReadyContext = {
  status: 'ready';
  restaurantId: number;
  branchId: number;
  hasAllBranches: boolean;
  selectBranch: (branch: StaffBranch) => void;
};

export type StaffBranchNeedsSelectionContext = {
  status: 'needs_selection';
  restaurantId: number;
  branches: StaffBranch[];
  selectBranch: (branch: StaffBranch) => void;
  isLoading: boolean;
};

export type StaffBranchNoAssignmentContext = {
  status: 'no_branch_assigned';
};

export type StaffBranchContextValue =
  | StaffBranchReadyContext
  | StaffBranchNeedsSelectionContext
  | StaffBranchNoAssignmentContext;

export function useStaffBranchContext(): StaffBranchContextValue {
  const [version, setVersion] = useState(0);
  const [branches, setBranches] = useState<StaffBranch[]>([]);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);

  useEffect(() => {
    const onBranchChanged = () => setVersion((value) => value + 1);
    window.addEventListener(STAFF_BRANCH_CHANGED_EVENT, onBranchChanged);
    return () => window.removeEventListener(STAFF_BRANCH_CHANGED_EVENT, onBranchChanged);
  }, []);

  const restaurantId = isStaffAuthenticated() ? getStaffRestaurantId() : null;
  const branchId = isStaffAuthenticated() ? getStaffBranchId() : null;
  const hasAllBranches = isStaffAuthenticated() ? getStaffHasAllBranches() : false;

  const selectBranch = useCallback((branch: StaffBranch) => {
    setStaffActiveBranch({
      id: branch.id,
      name: branch.name,
      branch_code: branch.branch_code,
    });
  }, []);

  useEffect(() => {
    if (!isStaffAuthenticated() || !hasAllBranches || !restaurantId || branchId) {
      setBranches([]);
      return;
    }

    let cancelled = false;
    setIsLoadingBranches(true);
    void listStaffBranches()
      .then((rows) => {
        if (!cancelled) {
          setBranches(rows);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBranches([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingBranches(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [branchId, hasAllBranches, restaurantId, version]);

  return useMemo(() => {
    void version;

    if (!isStaffAuthenticated() || !restaurantId) {
      return { status: 'no_branch_assigned' } satisfies StaffBranchNoAssignmentContext;
    }

    if (branchId) {
      return {
        status: 'ready',
        restaurantId,
        branchId,
        hasAllBranches,
        selectBranch,
      } satisfies StaffBranchReadyContext;
    }

    if (hasAllBranches) {
      return {
        status: 'needs_selection',
        restaurantId,
        branches,
        selectBranch,
        isLoading: isLoadingBranches,
      } satisfies StaffBranchNeedsSelectionContext;
    }

    return { status: 'no_branch_assigned' } satisfies StaffBranchNoAssignmentContext;
  }, [
    branchId,
    branches,
    hasAllBranches,
    isLoadingBranches,
    restaurantId,
    selectBranch,
    version,
  ]);
}

export function useStaffBranchIds() {
  const ctx = useStaffBranchContext();
  const isReady = ctx.status === 'ready';

  return {
    ctx,
    isReady,
    restaurantId: isReady ? ctx.restaurantId : null,
    branchId: isReady ? ctx.branchId : null,
  };
}
