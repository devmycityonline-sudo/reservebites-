import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { computeKioskUnitPrice } from '@/lib/kioskCart';
import { MAX_ITEM_QUANTITY } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { KioskMenuItem } from '@/utils/kioskMenuMapper';

export type KioskCustomizeResult = {
  variantId: number | null;
  addonIds: number[];
  quantity: number;
  specialInstructions: string;
  unitPrice: number;
};

type KioskItemCustomizeDialogProps = {
  item: KioskMenuItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (result: KioskCustomizeResult) => void;
};

function parsePrice(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

const KioskItemCustomizeDialog = ({
  item,
  open,
  onOpenChange,
  onConfirm,
}: KioskItemCustomizeDialogProps) => {
  const [variantId, setVariantId] = useState('');
  const [selectedAddons, setSelectedAddons] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item || !open) return;
    const defaultVariant =
      item.variants.find((v) => v.is_default) ?? item.variants[0] ?? null;
    setVariantId(defaultVariant ? String(defaultVariant.id) : '');
    setSelectedAddons([]);
    setQuantity(1);
    setInstructions('');
    setError(null);
  }, [item, open]);

  const unitPrice = useMemo(() => {
    if (!item) return 0;
    const vId = variantId ? Number(variantId) : null;
    return computeKioskUnitPrice(item, vId, selectedAddons);
  }, [item, variantId, selectedAddons]);

  const lineTotal = unitPrice * quantity;

  const toggleAddon = (groupId: number, optionId: number, maxSelect: number, checked: boolean) => {
    if (!item) return;
    const group = item.addon_groups.find((g) => g.id === groupId);
    if (!group) return;

    const groupOptionIds = group.options.map((o) => o.id);
    const currentInGroup = selectedAddons.filter((id) => groupOptionIds.includes(id));

    if (checked) {
      if (maxSelect === 1) {
        setSelectedAddons((prev) => [...prev.filter((id) => !groupOptionIds.includes(id)), optionId]);
        return;
      }
      if (currentInGroup.length >= maxSelect) {
        setError(`Pick at most ${maxSelect} from ${group.name}`);
        return;
      }
      setSelectedAddons((prev) => [...prev, optionId]);
    } else {
      setSelectedAddons((prev) => prev.filter((id) => id !== optionId));
    }
    setError(null);
  };

  const validate = (): boolean => {
    if (!item) return false;
    if (item.variants.length > 0 && !variantId) {
      setError('Please select a size / variant');
      return false;
    }
    for (const group of item.addon_groups) {
      const groupOptionIds = group.options.map((o) => o.id);
      const picked = selectedAddons.filter((id) => groupOptionIds.includes(id)).length;
      if (group.is_required && picked < Math.max(1, group.min_select)) {
        setError(`Please select ${group.name}`);
        return false;
      }
      if (picked < group.min_select) {
        setError(`Select at least ${group.min_select} for ${group.name}`);
        return false;
      }
    }
    setError(null);
    return true;
  };

  const handleConfirm = () => {
    if (!item || !validate()) return;
    const vId = variantId ? Number(variantId) : null;
    onConfirm({
      variantId: vId,
      addonIds: selectedAddons,
      quantity,
      specialInstructions: instructions.trim(),
      unitPrice,
    });
    onOpenChange(false);
  };

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden border-orange-100 p-0 sm:max-w-lg md:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-orange-50 bg-gradient-to-r from-orange-50 to-white px-5 py-4 sm:px-6">
          <DialogTitle className="text-xl font-black text-[#1A1A1A] sm:text-2xl">{item.name}</DialogTitle>
          <DialogDescription className="text-sm text-gray-500">
            Customize your order — tap options below
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {item.variants.length > 0 ? (
            <section>
              <h3 className="mb-3 text-sm font-black uppercase tracking-wide text-gray-500">Choose size</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {item.variants.map((variant) => {
                  const selected = variantId === String(variant.id);
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setVariantId(String(variant.id))}
                      className={cn(
                        'flex min-h-[3.5rem] items-center justify-between rounded-2xl border-2 p-4 text-left transition active:scale-[0.98]',
                        selected
                          ? 'border-[#E8612C] bg-orange-50 shadow-sm'
                          : 'border-gray-100 bg-white hover:border-orange-200',
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                            selected ? 'border-[#E8612C] bg-[#E8612C]' : 'border-gray-300 bg-white',
                          )}
                        >
                          {selected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
                        </span>
                        <span className="text-sm font-bold text-[#1A1A1A]">{variant.name}</span>
                      </div>
                      <span className="text-sm font-black text-[#E8612C]">
                        ₹{parsePrice(variant.price).toFixed(0)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {item.addon_groups.map((group) => (
            <section key={group.id}>
              <div className="mb-3">
                <h3 className="text-sm font-black uppercase tracking-wide text-gray-500">
                  {group.name}
                  {group.is_required ? <span className="text-red-500"> *</span> : null}
                </h3>
                <p className="text-xs text-gray-400">
                  {group.max_select === 1
                    ? 'Pick one'
                    : `Pick ${group.min_select}–${group.max_select}`}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {group.options.map((option) => {
                  const checked = selectedAddons.includes(option.id);
                  const useRadio = group.max_select === 1;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleAddon(group.id, option.id, group.max_select, !checked)}
                      className={cn(
                        'flex min-h-[3.5rem] items-center justify-between rounded-2xl border-2 p-4 text-left transition active:scale-[0.98]',
                        checked
                          ? 'border-[#E8612C] bg-orange-50 shadow-sm'
                          : 'border-gray-100 bg-white hover:border-orange-200',
                      )}
                    >
                      <div className="flex items-center gap-3">
                        {useRadio ? (
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                              checked ? 'border-[#E8612C] bg-[#E8612C]' : 'border-gray-300 bg-white',
                            )}
                          >
                            {checked ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
                          </span>
                        ) : (
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) =>
                              toggleAddon(group.id, option.id, group.max_select, Boolean(v))
                            }
                            onClick={(e) => e.stopPropagation()}
                            className="h-5 w-5 border-2 data-[state=checked]:border-[#E8612C] data-[state=checked]:bg-[#E8612C]"
                          />
                        )}
                        <span className="text-sm font-medium text-[#1A1A1A]">{option.name}</span>
                      </div>
                      <span className="text-sm font-bold text-gray-500">
                        {parsePrice(option.price) > 0
                          ? `+₹${parsePrice(option.price).toFixed(0)}`
                          : 'Free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <section>
            <Label className="text-sm font-black uppercase tracking-wide text-gray-500">
              Special instructions
            </Label>
            <Textarea
              className="mt-2 min-h-[80px] rounded-2xl border-gray-200 text-base"
              placeholder="E.g. less spicy, no onion..."
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={2}
            />
          </section>

          <section className="rounded-2xl border-2 border-gray-100 bg-gray-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-gray-600">Quantity</span>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-12 w-12 rounded-xl border-2"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-5 w-5" />
                </Button>
                <span className="w-8 text-center text-2xl font-black">{quantity}</span>
                <Button
                  type="button"
                  size="icon"
                  className={cn(
                    'h-12 w-12 rounded-xl bg-[#E8612C] hover:bg-orange-600',
                    quantity >= MAX_ITEM_QUANTITY && 'cursor-not-allowed opacity-50',
                  )}
                  disabled={quantity >= MAX_ITEM_QUANTITY}
                  onClick={() => setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))}
                >
                  <Plus className="h-5 w-5" />
                </Button>
              </div>
            </div>
            {quantity >= MAX_ITEM_QUANTITY ? (
              <p className="mt-1 text-xs text-muted-foreground">Maximum {MAX_ITEM_QUANTITY} per order</p>
            ) : null}
          </section>

          {error ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-600">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-gray-100 bg-white p-4 sm:p-5">
          <Button
            className="h-14 w-full rounded-2xl bg-[#E8612C] text-base font-black text-white hover:bg-orange-600"
            onClick={handleConfirm}
          >
            Add to cart — ₹{lineTotal.toFixed(0)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default KioskItemCustomizeDialog;
