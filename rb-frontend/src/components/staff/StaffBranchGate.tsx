import { Loader2 } from 'lucide-react';

import BranchRequiredCard from '@/components/shared/BranchRequiredCard';
import {
  useStaffBranchContext,
  type StaffBranchContextValue,
} from '@/hooks/useStaffBranchContext';

type StaffBranchBlockingViewProps = {
  context: StaffBranchContextValue;
  moduleLabel?: string;
};

export function StaffBranchBlockingView({
  context,
  moduleLabel = 'this page',
}: StaffBranchBlockingViewProps) {
  if (context.status === 'needs_selection') {
    if (context.isLoading) {
      return (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      );
    }

    return (
      <BranchRequiredCard
        title="Which branch are you working at?"
        description={`Select a branch to open ${moduleLabel}. Orders and stock are tracked separately at each location.`}
        branches={context.branches}
        onSelectBranch={context.selectBranch}
        hint="Your choice is saved for this session. Change it anytime from the branch menu in the header."
      />
    );
  }

  return (
    <BranchRequiredCard
      title="No branch assigned"
      description="Your account is not linked to a restaurant branch yet. Ask your manager or owner to assign you to a branch in Staff Management."
      hint="Once assigned, log out and log back in to refresh your access."
    />
  );
}

type StaffBranchGateProps = {
  children: React.ReactNode;
  moduleLabel?: string;
};

/**
 * Shows a friendly branch picker for all-branches staff, or a clear message when
 * no branch is assigned. Renders children once a branch is ready.
 */
const StaffBranchGate = ({ children, moduleLabel = 'this page' }: StaffBranchGateProps) => {
  const ctx = useStaffBranchContext();

  if (ctx.status === 'ready') {
    return <>{children}</>;
  }

  return <StaffBranchBlockingView context={ctx} moduleLabel={moduleLabel} />;
};

export default StaffBranchGate;
