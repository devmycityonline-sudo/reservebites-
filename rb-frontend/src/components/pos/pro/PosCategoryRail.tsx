import { LayoutGrid } from 'lucide-react';

import { posActivePill } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { MenuCategory } from '@/types/menu';

type PosCategoryRailProps = {
  categories: MenuCategory[];
  selectedId: number | 'all';
  onSelect: (id: number | 'all') => void;
  isLoading?: boolean;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
};

const categoryButtonClass = (active: boolean, horizontal: boolean) =>
  cn(
    'shrink-0 rounded-xl font-semibold transition-all',
    horizontal
      ? 'px-3 py-2 text-xs whitespace-nowrap'
      : 'mb-1.5 flex w-full flex-col items-center px-1 py-2.5 text-center text-[10px] leading-tight',
    active ? posActivePill : 'text-slate-600 hover:bg-white hover:text-[#FF5722]',
  );

const PosCategoryRail = ({
  categories,
  selectedId,
  onSelect,
  isLoading,
  orientation = 'vertical',
  className,
}: PosCategoryRailProps) => {
  const horizontal = orientation === 'horizontal';

  const allButton = (
    <button
      type="button"
      onClick={() => onSelect('all')}
      className={categoryButtonClass(selectedId === 'all', horizontal)}
    >
      {horizontal ? (
        <span className="inline-flex items-center gap-1.5">
          <LayoutGrid className="h-3.5 w-3.5" />
          All
        </span>
      ) : (
        <>
          <LayoutGrid className="h-4 w-4" />
          All
        </>
      )}
    </button>
  );

  const categoryButtons = isLoading ? (
    <p className={cn('text-slate-400', horizontal ? 'px-2 text-xs' : 'px-2 py-4 text-center text-[10px]')}>
      …
    </p>
  ) : (
    categories.map((cat) => (
      <button
        key={cat.id}
        type="button"
        onClick={() => onSelect(cat.id)}
        className={categoryButtonClass(selectedId === cat.id, horizontal)}
      >
        <span className={horizontal ? undefined : 'line-clamp-2'}>{cat.name}</span>
      </button>
    ))
  );

  if (horizontal) {
    return (
      <div className={cn('shrink-0 border-b border-orange-100 bg-orange-50/30', className)}>
        <div className="flex gap-1.5 overflow-x-auto p-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {allButton}
          {categoryButtons}
        </div>
      </div>
    );
  }

  return (
    <aside
      className={cn(
        'flex w-[88px] shrink-0 flex-col border-r border-orange-100 bg-orange-50/30 sm:w-[100px] lg:w-[108px]',
        className,
      )}
    >
      <div className="border-b border-orange-100 px-2 py-2.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF5722]">Menu</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {allButton}
        {categoryButtons}
      </div>
    </aside>
  );
};

export default PosCategoryRail;
