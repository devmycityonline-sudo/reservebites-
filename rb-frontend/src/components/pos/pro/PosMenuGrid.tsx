import { Clock } from 'lucide-react';

import heroFood from '@/assets/hero-food.jpg';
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
      <div className="flex h-full items-center justify-center text-sm text-slate-500">
        Loading menu…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500">
        No items in this category
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2.5 p-2.5 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {items.map((item) => {
        const qty = Object.entries(qtyByKey).reduce((sum, [lineKey, lineQty]) => {
          if (lineKey.startsWith(`${item.id}-`)) return sum + lineQty;
          return sum;
        }, 0);
        const soldOut = !item.is_available;
        const veg = isVegFoodType(item.food_type);
        const price = menuItemUnitPrice(item);
        const image = item.image || heroFood;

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
                className="absolute right-2 top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white shadow-md"
                style={{ backgroundColor: POS_ORANGE }}
              >
                {qty}
              </span>
            ) : null}
            {soldOut ? (
              <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 text-[11px] font-bold uppercase text-slate-700">
                Sold out
              </span>
            ) : null}
            <div className="relative h-24 shrink-0 overflow-hidden bg-slate-100 sm:h-28">
              <img
                src={image}
                alt=""
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span
                className={cn(
                  'absolute bottom-0 left-0 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white',
                  veg ? 'bg-emerald-600' : 'bg-rose-600',
                )}
              >
                {veg ? 'Veg' : 'Non-Veg'}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-2.5">
              <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900 sm:text-sm">
                {item.name}
              </h3>
              <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                <div>
                  <p className="text-sm font-bold" style={{ color: POS_ORANGE }}>
                    {formatRupee(price)}
                  </p>
                  {item.prep_time_minutes ? (
                    <p className="flex items-center gap-0.5 text-[10px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {item.prep_time_minutes}m
                    </p>
                  ) : null}
                </div>
                <span className="rounded-lg bg-orange-50 px-2 py-1 text-[10px] font-semibold text-[#FF5722] transition-colors group-hover:bg-[#FF5722] group-hover:text-white">
                  View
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
