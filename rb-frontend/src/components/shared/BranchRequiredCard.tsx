import { Building2, MapPin } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Branch } from '@/types/restaurant';

type BranchRequiredCardProps = {
  title?: string;
  description?: string;
  branches?: Branch[];
  onSelectBranch?: (branch: Branch) => void;
  hint?: string;
};

const BranchRequiredCard = ({
  title = 'Choose a branch first',
  description = 'Stock levels are tracked separately for each branch. Pick which location you want to work with.',
  branches = [],
  onSelectBranch,
  hint = 'You can also switch branches anytime from the menu at the top of the page.',
}: BranchRequiredCardProps) => {
  return (
    <div className="rounded-2xl border border-orange-100 bg-gradient-to-b from-orange-50/50 to-white p-8 text-center shadow-sm">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-orange-600">
        <MapPin className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{description}</p>

      {branches.length > 0 && onSelectBranch ? (
        <div className="mx-auto mt-6 grid max-w-lg gap-2 sm:grid-cols-2">
          {branches.map((branch) => (
            <Button
              key={branch.id}
              variant="outline"
              className="h-auto justify-start rounded-xl px-4 py-3 text-left"
              onClick={() => onSelectBranch(branch)}
            >
              <Building2 className="mr-2 h-4 w-4 shrink-0 text-orange-500" />
              <span className="truncate">{branch.name}</span>
            </Button>
          ))}
        </div>
      ) : null}

      {hint ? <p className="mx-auto mt-5 max-w-md text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
};

export default BranchRequiredCard;
