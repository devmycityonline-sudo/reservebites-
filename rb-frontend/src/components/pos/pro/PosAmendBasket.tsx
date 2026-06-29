import { useMemo, useState } from 'react';
import { Loader2, Minus, Plus, Send, Trash2, X } from 'lucide-react';

import type { PosCartItem } from '@/lib/posMenu';
import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { StagedAmendRemove } from '@/lib/posAmend';

type PosAmendBasketProps = {
  adds: PosCartItem[];
  removes: StagedAmendRemove[];
  onDiscard: () => void;
  onSend: () => void;
  isSubmitting?: boolean;
};

const PosAmendBasket = ({ adds, removes, onDiscard, onSend, isSubmitting }: PosAmendBasketProps) => {
  if (adds.length === 0 && removes.length === 0) return null;

  return (
    <div className="shrink-0 border-t border-amber-200 bg-amber-50/80 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Amend basket</p>
      <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs">
        {adds.map((line) => (
          <li key={`add-${line.menu_item_id}-${line.variant_id}-${line.addon_ids.join('-')}`} className="text-emerald-800">
            + {line.quantity}× {line.name}
            {line.variant_name ? ` (${line.variant_name})` : ''}
          </li>
        ))}
        {removes.map((line) => (
          <li key={`rm-${line.order_item_id}`} className="text-red-700 line-through">
            − {line.quantity}× {line.name}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onSend}
          className={cn('flex flex-1 items-center justify-center gap-1 rounded-lg py-2 text-xs font-bold text-white', posPrimaryBtn)}
        >
          {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send Amendment
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onDiscard}
          className="rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default PosAmendBasket;

export type PosAmendRemovePickerProps = {
  open: boolean;
  itemName: string;
  maxQuantity: number;
  onConfirm: (quantity: number) => void;
  onCancel: () => void;
};

export function PosAmendRemovePicker({
  open,
  itemName,
  maxQuantity,
  onConfirm,
  onCancel,
}: PosAmendRemovePickerProps) {
  const [qty, setQty] = useState(1);

  useMemo(() => {
    if (open) setQty(1);
  }, [open, itemName]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-xs rounded-2xl bg-white p-4 shadow-xl">
        <p className="text-sm font-bold text-slate-900">Remove from order</p>
        <p className="mt-1 text-xs text-slate-600">{itemName}</p>
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" className="rounded border p-1" onClick={() => setQty((q) => Math.max(1, q - 1))}>
            <Minus className="h-4 w-4" />
          </button>
          <span className="text-lg font-bold">{qty}</span>
          <button type="button" className="rounded border p-1" onClick={() => setQty((q) => Math.min(maxQuantity, q + 1))}>
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-center text-[10px] text-slate-400">Max {maxQuantity}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onCancel} className="flex-1 rounded-lg border py-2 text-xs font-semibold">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(qty)}
            className="flex-1 rounded-lg bg-red-600 py-2 text-xs font-bold text-white"
          >
            Stage removal
          </button>
        </div>
      </div>
    </div>
  );
}
