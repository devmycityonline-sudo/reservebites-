import { Clock } from 'lucide-react';

import heroFood from '@/assets/hero-food.jpg';
import { resolveMediaUrl } from '@/lib/mediaUrl';
import { isVegFoodType, menuItemUnitPrice } from '@/lib/posMenu';
import { POS_ORANGE } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { MenuItem } from '@/types/menu';

type PosMenuGridProps = {
  items: MenuItem[];
  qtyByKey: Record<string, number>;
  highlightedItemId?: number | null;
  onItemClick: (item: MenuItem) => void;
  disabled?: boolean;
  isLoading?: boolean;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const PosMenuGrid = ({
  items,
  qtyByKey,
  highlightedItemId,
  onItemClick,
  disabled,
  isLoading,
}: PosMenuGridProps) => {
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-base text-slate-500">
        Loading menu…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-base text-slate-500">
        No items in this category
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 md:gap-4 md:p-4">
      {items.map((item) => {
        const qty = Object.entries(qtyByKey).reduce((sum, [lineKey, lineQty]) => {
          if (lineKey.startsWith(`${item.id}-`)) return sum + lineQty;
          return sum;
        }, 0);
        const soldOut = !item.is_available;
        const veg = isVegFoodType(item.food_type);
        const price = menuItemUnitPrice(item);
        const image = resolveMediaUrl(item.image) || heroFood;

        return (
          <button
            key={item.id}
            type="button"
            data-pos-menu-item={item.id}
            disabled={disabled}
            onClick={() => onItemClick(item)}
            className={cn(
              'group relative flex flex-col overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition-all',
              'hover:-translate-y-0.5 hover:border-[#FF5722]/40 hover:shadow-lg active:scale-[0.98]',
              qty > 0 ? 'border-[#FF5722] ring-2 ring-[#FF5722]/20' : 'border-slate-100',
              highlightedItemId === item.id && 'ring-2 ring-amber-400 ring-offset-1',
              soldOut && 'opacity-60',
              disabled && 'pointer-events-none opacity-50',
            )}
          >
            {qty > 0 ? (
              <span
                className="absolute right-2.5 top-2.5 z-10 flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-bold text-white shadow-md"
                style={{ backgroundColor: POS_ORANGE }}
              >
                {qty}
              </span>
            ) : null}
            {soldOut ? (
              <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/80 text-xs font-bold uppercase tracking-wide text-slate-700">
                Sold out
              </span>
            ) : null}
            <div className="relative h-32 shrink-0 overflow-hidden bg-slate-100 sm:h-36 md:h-40 lg:h-44">
              <img
                src={image}
                alt=""
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span
                className={cn(
                  'absolute bottom-0 left-0 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white sm:text-xs',
                  veg ? 'bg-emerald-600' : 'bg-rose-600',
                )}
              >
                {veg ? 'Veg' : 'Non-Veg'}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-3 md:p-3.5">
              <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 sm:text-base">
                {item.name}
              </h3>
              <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
                <div>
                  <p className="text-base font-bold sm:text-lg" style={{ color: POS_ORANGE }}>
                    {formatRupee(price)}
                  </p>
                  {item.prep_time_minutes ? (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {item.prep_time_minutes} min
                    </p>
                  ) : null}
                </div>
                <span className="rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-[#FF5722] transition-colors group-hover:bg-[#FF5722] group-hover:text-white sm:px-3 sm:text-sm">
                  Add
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};

export default PosMenuGrid;
