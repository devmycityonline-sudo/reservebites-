import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Minus, Plus } from 'lucide-react';

import { FoodTypeIcon } from '@/components/menu/FoodTypeIcon';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { MAX_ITEM_QUANTITY } from '@/lib/constants';
import { formatSavedAtLabel } from '@/lib/itemCustomizationMemory';
import {
  formatRepeatCustomizationLines,
  type ResolvedLastCustomization,
} from '@/lib/lastItemCustomization';
import { getMenuItemImage, MENU_ITEM_IMAGE_FALLBACK } from '@/lib/menuItemImage';
import { cn } from '@/lib/utils';
import type { APIMenuItem, AddToCartPayload } from '@/types/customer';

type Props = {
  item: APIMenuItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastCustomization: ResolvedLastCustomization;
  branchId: number;
  serviceType: AddToCartPayload['service_type'];
  onConfirm: (payload: AddToCartPayload) => Promise<void>;
  onEdit: () => void;
  onAddNew: () => void;
};

function parsePrice(value: string): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function computeUnitPrice(item: APIMenuItem, variantId: number | null, addonIds: number[]): number {
  const variant = item.variants.find((entry) => entry.id === variantId);
  const base = variant
    ? parsePrice(variant.price)
    : parsePrice(item.discounted_price || item.base_price);

  let addonsTotal = 0;
  for (const group of item.addon_groups) {
    for (const option of group.options) {
      if (addonIds.includes(option.id)) {
        addonsTotal += parsePrice(option.price);
      }
    }
  }

  return base + addonsTotal;
}

const RepeatCustomizationSheet = ({
  item,
  open,
  onOpenChange,
  lastCustomization,
  branchId,
  serviceType,
  onConfirm,
  onEdit,
  onAddNew,
}: Props) => {
  const [quantity, setQuantity] = useState(lastCustomization.quantity);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuantity(lastCustomization.quantity);
  }, [open, lastCustomization.quantity]);

  const unitPrice = useMemo(
    () =>
      computeUnitPrice(item, lastCustomization.variant_id, lastCustomization.selected_addons),
    [item, lastCustomization.selected_addons, lastCustomization.variant_id],
  );

  const lineTotal = unitPrice * quantity;
  const summaryLines = useMemo(
    () => formatRepeatCustomizationLines(item, lastCustomization),
    [item, lastCustomization],
  );

  const basePrice = parsePrice(item.base_price);
  const currentBase = parsePrice(item.discounted_price || item.base_price);
  const hasOffer = item.discount_percent && parseFloat(item.discount_percent) > 0 && basePrice > currentBase;

  const handleAdd = async () => {
    setSubmitting(true);
    try {
      await onConfirm({
        branch_id: branchId,
        menu_item_id: item.id,
        variant_id: lastCustomization.variant_id,
        quantity,
        selected_addons: lastCustomization.selected_addons,
        special_instructions: lastCustomization.special_instructions,
        service_type: serviceType,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className={cn(
          'max-h-[88vh] overflow-y-auto rounded-t-2xl px-4 pb-6 pt-5',
          'sm:fixed sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:shadow-xl',
        )}
      >
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle className="text-lg font-bold">Repeat last used customization?</SheetTitle>
          <SheetDescription className="flex items-center gap-1.5 text-xs">
            {formatSavedAtLabel(lastCustomization.saved_at)}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 rounded-xl border bg-card p-3 shadow-sm">
          <div className="flex gap-3">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
              <img
                src={getMenuItemImage(item.image)}
                alt=""
                className="h-full w-full object-cover"
                onError={(event) => {
                  if (event.currentTarget.src !== MENU_ITEM_IMAGE_FALLBACK) {
                    event.currentTarget.src = MENU_ITEM_IMAGE_FALLBACK;
                  }
                }}
              />
              <FoodTypeIcon
                type={item.food_type}
                size="xs"
                className="absolute bottom-1 left-1 bg-white/90"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-2 text-sm font-bold leading-snug text-slate-900">
                  {item.name}
                </p>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="w-5 text-center text-sm font-semibold">{quantity}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className={cn(
                      'h-7 w-7',
                      quantity >= MAX_ITEM_QUANTITY && 'cursor-not-allowed opacity-50',
                    )}
                    disabled={quantity >= MAX_ITEM_QUANTITY}
                    onClick={() => setQuantity((value) => Math.min(MAX_ITEM_QUANTITY, value + 1))}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                {hasOffer ? (
                  <span className="text-xs text-muted-foreground line-through">
                    {'\u20B9'}
                    {basePrice.toFixed(0)}
                  </span>
                ) : null}
                <span className="text-sm font-bold text-slate-900">
                  {'\u20B9'}
                  {unitPrice.toFixed(0)}
                </span>
                {hasOffer ? (
                  <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#f05a28]">
                    {parseFloat(item.discount_percent).toFixed(0)}% off
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {summaryLines.length > 0 ? (
            <div className="mt-3 space-y-1 border-t pt-3 text-sm text-slate-600">
              {summaryLines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            className="mt-3 inline-flex items-center gap-0.5 text-sm font-medium text-[#f05a28] hover:underline"
            onClick={onEdit}
          >
            Edit
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <button
          type="button"
          className="mt-4 text-sm font-semibold text-[#f05a28] hover:underline"
          onClick={onAddNew}
        >
          + Add new customisation
        </button>

        <SheetFooter className="mt-5 sm:justify-stretch">
          <Button
            className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
            disabled={submitting}
            onClick={() => void handleAdd()}
          >
            {submitting ? 'Adding...' : `Add to cart \u2014 \u20B9${lineTotal.toFixed(0)}`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default RepeatCustomizationSheet;
