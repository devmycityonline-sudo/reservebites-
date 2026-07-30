import { Clock, Minus, Plus, Sparkles } from 'lucide-react';

import heroFood from '@/assets/hero-food.jpg';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { resolveMediaUrl } from '@/lib/mediaUrl';
import { isVegFoodType, menuItemNeedsCustomization, menuItemUnitPrice } from '@/lib/posMenu';
import { POS_ORANGE, posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { MenuItem } from '@/types/menu';

type PosMenuItemDialogProps = {
  item: MenuItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  qty: number;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  disabled?: boolean;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const foodTypeLabel = (foodType: MenuItem['food_type']) => {
  switch (foodType) {
    case 'veg':
      return 'Veg';
    case 'non_veg':
      return 'Non-Veg';
    case 'egg':
      return 'Egg';
    case 'jain':
      return 'Jain';
    case 'vegan':
      return 'Vegan';
    default:
      return foodType;
  }
};

const PosMenuItemDialog = ({
  item,
  open,
  onOpenChange,
  qty,
  onAdd,
  onRemove,
  onCustomize,
  disabled,
}: PosMenuItemDialogProps) => {
  if (!item) return null;

  const soldOut = !item.is_available;
  const needsCustomization = menuItemNeedsCustomization(item);
  const veg = isVegFoodType(item.food_type);
  const price = menuItemUnitPrice(item);
  const image = resolveMediaUrl(item.image) || heroFood;

  const handleCustomize = () => {
    onOpenChange(false);
    onCustomize(item);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-hidden border-orange-100 p-0 sm:max-w-md [&>button]:right-3 [&>button]:top-3 [&>button]:flex [&>button]:h-8 [&>button]:w-8 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:border [&>button]:border-white/60 [&>button]:bg-white/95 [&>button]:opacity-100 [&>button]:shadow-md [&>button]:backdrop-blur-sm [&>button]:hover:bg-white">
        <div className="relative h-48 w-full shrink-0 overflow-hidden bg-slate-100 sm:h-52">
          <img src={image} alt={item.name} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
          <span
            className={cn(
              'absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-md',
              veg ? 'bg-emerald-600' : 'bg-rose-600',
            )}
          >
            {foodTypeLabel(item.food_type)}
          </span>
          {qty > 0 ? (
            <span
              className="absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-md"
              style={{ backgroundColor: POS_ORANGE }}
            >
              {qty} in order
            </span>
          ) : null}
          {soldOut ? (
            <span className="absolute inset-0 flex items-center justify-center bg-white/80 text-sm font-bold uppercase tracking-wider text-slate-700">
              Sold out
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-4 p-5">
          <DialogHeader className="space-y-2 text-left">
            <DialogTitle className="text-xl font-bold leading-tight text-slate-900">{item.name}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-600">
              {item.description?.trim() || 'Freshly prepared for your order.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-2xl font-bold" style={{ color: POS_ORANGE }}>
              {formatRupee(price)}
            </p>
            {item.prep_time_minutes ? (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" />
                {item.prep_time_minutes} min prep
              </p>
            ) : null}
            {item.tags?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-medium text-[#FF5722]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          {needsCustomization ? (
            <div className="rounded-2xl border border-orange-100 bg-orange-50/60 p-4">
              <div className="mb-3 flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5722]" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Customizable item</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Choose size, add-ons, and special instructions before adding to the order.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={disabled || soldOut}
                onClick={handleCustomize}
                className={cn(
                  'flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all disabled:opacity-40',
                  posPrimaryBtn,
                )}
              >
                Customize & Add
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
              <p className="mb-3 text-center text-sm font-medium text-slate-600">Quantity</p>
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={disabled || soldOut || qty === 0}
                  onClick={() => onRemove(item)}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-700 shadow-sm transition-all hover:border-[#FF5722]/40 hover:bg-orange-50 active:scale-95 disabled:opacity-30"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="min-w-[3rem] text-center text-3xl font-bold tabular-nums text-slate-900">
                  {qty}
                </span>
                <button
                  type="button"
                  disabled={disabled || soldOut}
                  onClick={() => onAdd(item)}
                  className={cn(
                    'flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-md transition-all active:scale-95 disabled:opacity-40',
                    posPrimaryBtn,
                  )}
                  aria-label="Increase quantity"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
              <button
                type="button"
                disabled={disabled || soldOut}
                onClick={() => onAdd(item)}
                className={cn(
                  'mt-4 flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all disabled:opacity-40',
                  posPrimaryBtn,
                )}
              >
                {qty > 0 ? 'Add one more' : 'Add to order'}
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PosMenuItemDialog;
