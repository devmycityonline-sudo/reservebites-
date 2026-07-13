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
      ? 'px-4 py-2.5 text-sm whitespace-nowrap sm:text-base'
      : 'mb-2 flex w-full flex-col items-center gap-2 px-2.5 py-4 text-center text-sm leading-snug sm:text-[15px]',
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
          <LayoutGrid className="h-4 w-4 sm:h-5 sm:w-5" />
          All
        </span>
      ) : (
        <>
          <LayoutGrid className="h-6 w-6" />
          <span>All</span>
        </>
      )}
    </button>
  );

  const categoryButtons = isLoading ? (
    <p className={cn('text-slate-400', horizontal ? 'px-2 text-sm' : 'px-2 py-4 text-center text-sm')}>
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
        <div className="flex gap-2 overflow-x-auto p-2.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {allButton}
          {categoryButtons}
        </div>
      </div>
    );
  }

  return (
    <aside
      className={cn(
        'flex w-[168px] shrink-0 flex-col border-r border-orange-100 bg-orange-50/30 sm:w-[184px] lg:w-[200px]',
        className,
      )}
    >
      <div className="border-b border-orange-100 px-4 py-3.5">
        <p className="text-sm font-bold uppercase tracking-wider text-[#FF5722]">Menu</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {allButton}
        {categoryButtons}
      </div>
    </aside>
  );
};

export default PosCategoryRail;
