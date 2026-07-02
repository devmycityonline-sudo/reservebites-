import { Clock, Minus, Plus } from 'lucide-react';

import heroFood from '@/assets/hero-food.jpg';
import { isVegFoodType, menuItemNeedsCustomization, menuItemUnitPrice } from '@/lib/posMenu';
import { POS_ORANGE, posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { MenuItem } from '@/types/menu';

type PosMenuGridProps = {
  items: MenuItem[];
  qtyByKey: Record<string, number>;
  highlightedItemId?: number | null;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  disabled?: boolean;
  isLoading?: boolean;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const PosMenuGrid = ({
  items,
  qtyByKey,
  highlightedItemId,
  onAdd,
  onRemove,
  onCustomize,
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
    <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {items.map((item) => {
        const qty = Object.entries(qtyByKey).reduce((sum, [lineKey, lineQty]) => {
          if (lineKey.startsWith(`${item.id}-`)) return sum + lineQty;
          return sum;
        }, 0);
        const needsCustomization = menuItemNeedsCustomization(item);
        const soldOut = !item.is_available;
        const veg = isVegFoodType(item.food_type);
        const price = menuItemUnitPrice(item);
        const image = item.image || heroFood;

        return (
          <article
            key={item.id}
            data-pos-menu-item={item.id}
            className={cn(
              'relative flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm transition-shadow hover:shadow-md',
              qty > 0 ? 'border-[#FF5722] ring-2 ring-[#FF5722]/20' : 'border-slate-100',
              highlightedItemId === item.id && 'ring-2 ring-amber-400 ring-offset-1',
              soldOut && 'opacity-60',
            )}
          >
            {qty > 0 ? (
              <span
                className="absolute right-1.5 top-1.5 z-10 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white shadow"
                style={{ backgroundColor: POS_ORANGE }}
              >
                {qty}
              </span>
            ) : null}
            {soldOut ? (
              <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 text-[10px] font-bold uppercase text-slate-700">
                Sold out
              </span>
            ) : null}
            <div className="relative h-16 shrink-0 overflow-hidden bg-slate-100">
              <img src={image} alt="" className="h-full w-full object-cover" />
              <span
                className={cn(
                  'absolute bottom-0 left-0 px-1 py-px text-[8px] font-bold uppercase text-white',
                  veg ? 'bg-emerald-600' : 'bg-rose-600',
                )}
              >
                {veg ? 'V' : 'NV'}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-1.5">
              <h3 className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-900">
                {item.name}
              </h3>
              <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                <div>
                  <p className="text-xs font-bold" style={{ color: POS_ORANGE }}>
                    {formatRupee(price)}
                  </p>
                  {item.prep_time_minutes ? (
                    <p className="flex items-center gap-0.5 text-[9px] text-slate-400">
                      <Clock className="h-2.5 w-2.5" />
                      {item.prep_time_minutes}m
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center">
                  <button
                    type="button"
                    disabled={disabled || soldOut || qty === 0}
                    onClick={() => onRemove(item)}
                    className="flex h-6 w-6 items-center justify-center rounded-l border border-slate-200 text-slate-600 disabled:opacity-30"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="flex h-6 w-5 items-center justify-center border-y border-slate-200 text-[10px] font-bold">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={disabled || soldOut}
                    onClick={() => (needsCustomization ? onCustomize(item) : onAdd(item))}
                    className={cn('flex h-6 w-6 items-center justify-center rounded-r text-white disabled:opacity-40', posPrimaryBtn)}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

export default PosMenuGrid;
