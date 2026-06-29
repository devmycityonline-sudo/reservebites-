import { LayoutGrid } from 'lucide-react';

import { posActivePill } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { MenuCategory } from '@/types/menu';

type PosCategoryRailProps = {
  categories: MenuCategory[];
  selectedId: number | 'all';
  onSelect: (id: number | 'all') => void;
  isLoading?: boolean;
};

const PosCategoryRail = ({
  categories,
  selectedId,
  onSelect,
  isLoading,
}: PosCategoryRailProps) => (
  <aside className="flex w-[108px] shrink-0 flex-col border-r border-orange-100 bg-orange-50/30">
    <div className="border-b border-orange-100 px-2 py-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF5722]">Menu</p>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
      <button
        type="button"
        onClick={() => onSelect('all')}
        className={cn(
          'mb-1.5 flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center text-[10px] font-semibold transition-all',
          selectedId === 'all'
            ? posActivePill
            : 'text-slate-600 hover:bg-white hover:text-[#FF5722]',
        )}
      >
        <LayoutGrid className="h-4 w-4" />
        All
      </button>
      {isLoading ? (
        <p className="px-2 py-4 text-center text-[10px] text-slate-400">…</p>
      ) : (
        categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect(cat.id)}
            className={cn(
              'mb-1.5 flex w-full flex-col items-center rounded-xl px-1 py-2.5 text-center text-[10px] font-semibold leading-tight transition-all',
              selectedId === cat.id
                ? posActivePill
                : 'text-slate-600 hover:bg-white hover:text-[#FF5722]',
            )}
          >
            <span className="line-clamp-2">{cat.name}</span>
          </button>
        ))
      )}
    </div>
  </aside>
);

export default PosCategoryRail;
