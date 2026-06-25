import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  useStaffBranchContext,
  type StaffBranchReadyContext,
  type StaffBranchContextValue,
} from '@/hooks/useStaffBranchContext';
import type { StaffBranch } from '@/services/staffBranchesApi';

export const STAFF_NO_BRANCH_MESSAGE =
  'No branch assigned. Contact your restaurant owner.';

type StaffBranchGateProps = {
  children: (context: StaffBranchReadyContext) => ReactNode;
  className?: string;
};

function StaffBranchPicker({
  branches,
  isLoading,
  onSelect,
}: {
  branches: StaffBranch[];
  isLoading: boolean;
  onSelect: (branch: StaffBranch) => void;
}) {
  if (isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-orange-100 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">Select a branch</h2>
      <p className="mt-1 text-sm text-slate-500">
        Your account can access all branches. Choose which branch to work in for this session.
      </p>
      <div className="mt-4 space-y-2">
        {branches.map((branch) => (
          <Button
            key={branch.id}
            type="button"
            variant="outline"
            className="h-auto w-full justify-start rounded-xl px-4 py-3 text-left"
            onClick={() => onSelect(branch)}
          >
            <span className="block font-semibold text-slate-900">{branch.name}</span>
            <span className="block text-xs text-slate-500">
              {branch.branch_code}
              {branch.city ? ` · ${branch.city}` : ''}
            </span>
          </Button>
        ))}
        {branches.length === 0 ? (
          <p className="text-sm text-amber-800">{STAFF_NO_BRANCH_MESSAGE}</p>
        ) : null}
      </div>
    </div>
  );
}

const StaffBranchGate = ({ children, className }: StaffBranchGateProps) => {
  const branchContext = useStaffBranchContext();

  if (branchContext.status === 'needs_selection') {
    return (
      <div className={className}>
        <StaffBranchPicker
          branches={branchContext.branches}
          isLoading={branchContext.isLoading}
          onSelect={branchContext.selectBranch}
        />
      </div>
    );
  }

  if (branchContext.status === 'no_branch_assigned') {
    return (
      <div className={className}>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          {STAFF_NO_BRANCH_MESSAGE}
        </div>
      </div>
    );
  }

  return <>{children(branchContext)}</>;
};

export default StaffBranchGate;

export function StaffBranchBlockingView({
  context,
}: {
  context: Exclude<StaffBranchContextValue, StaffBranchReadyContext>;
}) {
  if (context.status === 'needs_selection') {
    return (
      <StaffBranchPicker
        branches={context.branches}
        isLoading={context.isLoading}
        onSelect={context.selectBranch}
      />
    );
  }

  return (
    <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
      {STAFF_NO_BRANCH_MESSAGE}
    </div>
  );
}
