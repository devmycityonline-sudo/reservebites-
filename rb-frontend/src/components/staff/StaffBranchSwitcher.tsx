import { useEffect, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  getStaffBranchId,
  getStaffBranchName,
  getStaffHasAllBranches,
  isStaffAuthenticated,
  setStaffActiveBranch,
} from '@/lib/staffAuth';
import { listStaffBranches, type StaffBranch } from '@/services/staffBranchesApi';

const StaffBranchSwitcher = () => {
  const [branches, setBranches] = useState<StaffBranch[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const activeBranchId = getStaffBranchId();
  const activeBranchName = getStaffBranchName();

  useEffect(() => {
    if (!isStaffAuthenticated() || !getStaffHasAllBranches()) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    void listStaffBranches()
      .then((rows) => {
        if (!cancelled) {
          setBranches(rows);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeBranchId]);

  if (!isStaffAuthenticated() || !getStaffHasAllBranches() || branches.length <= 1) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-[220px] rounded-xl">
          <span className="truncate">{activeBranchName ?? 'Select branch'}</span>
          {isLoading ? (
            <Loader2 className="ml-2 h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <ChevronDown className="ml-2 h-3.5 w-3.5 shrink-0" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {branches.map((branch) => (
          <DropdownMenuItem
            key={branch.id}
            className={branch.id === activeBranchId ? 'font-semibold text-orange-600' : ''}
            onClick={() =>
              setStaffActiveBranch({
                id: branch.id,
                name: branch.name,
                branch_code: branch.branch_code,
              })
            }
          >
            {branch.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default StaffBranchSwitcher;
