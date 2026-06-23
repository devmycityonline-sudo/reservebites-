import { MapPin, Store } from "lucide-react";

import { cn } from "@/lib/utils";
import type { PublicBranch } from "@/types/customer";

type Props = {
  branches: PublicBranch[];
  selectedBranchId: number | null;
  onSelect: (branchId: number) => void;
  loading?: boolean;
};

const BranchPicker = ({ branches, selectedBranchId, onSelect, loading }: Props) => {
  if (branches.length <= 1) return null;

  return (
    <section className="mb-6 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Store className="h-4 w-4 text-[#f05a28]" />
        <h2 className="text-sm font-bold text-gray-900">Choose location</h2>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
          {branches.length} branches
        </span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {branches.map((branch) => {
          const selected = branch.id === selectedBranchId;
          const address = branch.address_line1 || branch.address || branch.city;

          return (
            <button
              key={branch.id}
              type="button"
              disabled={loading}
              onClick={() => onSelect(branch.id)}
              className={cn(
                "min-w-[210px] shrink-0 rounded-xl border p-3 text-left transition",
                selected ? "border-[#f05a28] bg-orange-50 ring-1 ring-[#f05a28]/30" : "border-gray-200 hover:border-gray-300",
                loading && "pointer-events-none opacity-60",
              )}
            >
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-gray-900">{branch.name}</p>
                {branch.is_primary ? (
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">Main</span>
                ) : null}
              </div>
              <p className="mt-1 flex items-start gap-1 text-xs text-gray-500 line-clamp-2">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                {address}
              </p>
              <p className={cn("mt-2 text-[11px] font-medium", branch.is_open_now ? "text-green-600" : "text-red-600")}>
                {branch.is_open_now ? "Open now" : "Closed"}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default BranchPicker;
