import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import PosAccessDenied from '@/components/auth/PosAccessDenied';
import BranchRequiredCard from '@/components/shared/BranchRequiredCard';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { useBranchContext } from '@/hooks/useBranchContext';

type InventoryBranchGateProps = {
  children: ReactNode;
  moduleLabel?: string;
};

/**
 * Owner-panel wrapper: ensures a branch is selected before showing branch-scoped inventory UI.
 */
const InventoryBranchGate = ({
  children,
  moduleLabel = 'inventory',
}: InventoryBranchGateProps) => {
  const { restaurantId, branchId } = useBranchContext();
  const ownerPanel = useOwnerPanelContext(true);

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <BranchRequiredCard
          title="Select a restaurant"
          description="Choose a restaurant from your dashboard to manage inventory."
          hint="Open the owner dashboard and pick a restaurant first."
        />
      </OwnerPanelLayout>
    );
  }

  if (!branchId) {
    const branches = ownerPanel?.activeRestaurant?.branches?.filter((b) => b.is_active) ?? [];
    return (
      <OwnerPanelLayout>
        <BranchRequiredCard
          title="Which branch are you managing?"
          description={`Pick a branch to view ${moduleLabel}. Each branch keeps its own stock counts.`}
          branches={branches}
          onSelectBranch={(branch) => {
            if (ownerPanel?.activeRestaurant) {
              ownerPanel.switchBranch(ownerPanel.activeRestaurant, branch);
            }
          }}
          hint="Use the branch dropdown in the top bar anytime to switch locations."
        />
      </OwnerPanelLayout>
    );
  }

  return <>{children}</>;
};

export default InventoryBranchGate;
