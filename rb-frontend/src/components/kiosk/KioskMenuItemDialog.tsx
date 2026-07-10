import { Clock, Minus, Plus, Sparkles } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { kioskItemNeedsCustomization } from '@/lib/kioskCart';
import { cn } from '@/lib/utils';
import type { KioskMenuItem } from '@/utils/kioskMenuMapper';

import { KioskImage } from './KioskImage';

type KioskMenuItemDialogProps = {
  item: KioskMenuItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  qty: number;
  onAdd: (item: KioskMenuItem) => void;
  onRemove: (item: KioskMenuItem) => void;
  onCustomize: (item: KioskMenuItem) => void;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const KioskMenuItemDialog = ({
  item,
  open,
  onOpenChange,
  qty,
  onAdd,
  onRemove,
  onCustomize,
}: KioskMenuItemDialogProps) => {
  if (!item) return null;

  const needsCustomization = kioskItemNeedsCustomization(item);
  const priceLabel =
    item.variants.length > 1
      ? `From ${formatRupee(item.displayPrice)}`
      : formatRupee(item.displayPrice);

  const handleCustomize = () => {
    onOpenChange(false);
    onCustomize(item);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] gap-0 overflow-hidden border-orange-100 p-0 sm:max-w-lg md:max-w-xl [&>button]:right-4 [&>button]:top-4 [&>button]:flex [&>button]:h-10 [&>button]:w-10 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:border [&>button]:border-white/70 [&>button]:bg-white/95 [&>button]:opacity-100 [&>button]:shadow-lg">
        <div className="relative h-48 w-full shrink-0 overflow-hidden bg-gray-100 sm:h-56 md:h-60">
          <KioskImage src={item.image} alt={item.name} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
          <span
            className={cn(
              'absolute left-4 top-4 rounded-full px-3 py-1.5 text-xs font-black uppercase tracking-wide text-white shadow-lg',
              item.isVeg ? 'bg-emerald-600' : 'bg-rose-600',
            )}
          >
            {item.isVeg ? 'Veg' : 'Non-Veg'}
          </span>
          {item.isBestSeller ? (
            <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-[#E8612C] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg">
              <Sparkles className="h-3 w-3" /> Best Seller
            </span>
          ) : null}
          {qty > 0 ? (
            <span className="absolute bottom-4 right-4 rounded-full bg-white/95 px-3 py-1.5 text-sm font-black text-[#E8612C] shadow-lg">
              {qty} in cart
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <DialogHeader className="space-y-2 text-left">
            <DialogTitle className="text-2xl font-black leading-tight text-[#1A1A1A] sm:text-3xl">
              {item.name}
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-gray-500 sm:text-base">
              {item.description?.trim() || 'Freshly prepared for your order.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-3xl font-black text-[#E8612C]">{priceLabel}</p>
            {item.prep_time_minutes ? (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1.5 text-xs font-bold text-gray-600">
                <Clock className="h-4 w-4" />
                {item.prep_time_minutes} min
              </p>
            ) : null}
            {item.tags?.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#E8612C]"
              >
                {tag}
              </span>
            ))}
          </div>

          {needsCustomization ? (
            <div className="rounded-3xl border-2 border-orange-100 bg-gradient-to-br from-orange-50 to-white p-5">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8612C] text-white shadow-md">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-black text-[#1A1A1A]">Make it yours</p>
                  <p className="mt-1 text-sm text-gray-500">
                    Pick your size, add-ons, and any special notes before adding to cart.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCustomize}
                className="flex h-14 w-full items-center justify-center rounded-2xl bg-[#E8612C] text-base font-black text-white shadow-lg shadow-orange-500/25 transition active:scale-[0.98] hover:bg-orange-600"
              >
                Customize & Add
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border border-gray-100 bg-gray-50/80 p-5">
              <p className="mb-4 text-center text-sm font-bold text-gray-500">Quantity</p>
              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  disabled={qty === 0}
                  onClick={() => onRemove(item)}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-gray-200 bg-white text-[#E8612C] shadow-sm transition active:scale-95 disabled:opacity-30"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-6 w-6" />
                </button>
                <span className="min-w-[3rem] text-center text-4xl font-black tabular-nums text-[#1A1A1A]">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => onAdd(item)}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8612C] text-white shadow-lg transition active:scale-95 hover:bg-orange-600"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-6 w-6" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onAdd(item)}
                className="mt-5 flex h-14 w-full items-center justify-center rounded-2xl bg-[#E8612C] text-base font-black text-white shadow-lg transition active:scale-[0.98] hover:bg-orange-600"
              >
                {qty > 0 ? 'Add one more' : 'Add to cart'}
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default KioskMenuItemDialog;
