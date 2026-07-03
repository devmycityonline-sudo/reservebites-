import { useMemo, useState } from 'react';
import { Loader2, MessageSquare, Minus, Plus, Send, Trash2, X } from 'lucide-react';

import type { PosCartItem } from '@/lib/posMenu';
import { cartLineKey } from '@/lib/posMenu';
import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { StagedAmendRemove } from '@/lib/posAmend';

type PosAmendBasketProps = {
  adds: PosCartItem[];
  removes: StagedAmendRemove[];
  onDiscard: () => void;
  onSend: () => void;
  onUpdateLineNote?: (lineKey: string, note: string) => void;
  isSubmitting?: boolean;
};

const PosAmendBasket = ({ adds, removes, onDiscard, onSend, onUpdateLineNote, isSubmitting }: PosAmendBasketProps) => {
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  if (adds.length === 0 && removes.length === 0) return null;

  return (
    <div className="shrink-0 border-t border-amber-200 bg-amber-50/80 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Amend basket</p>
      <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs">
        {adds.map((line) => {
          const key = cartLineKey(line);
          const lineNote = line.special_instructions?.trim() ?? '';
          const isEditing = editingNoteKey === key;
          return (
            <li key={`add-${key}`} className="text-emerald-800">
              <div className="flex items-start justify-between gap-2">
                <span>
                  + {line.quantity}× {line.name}
                  {line.variant_name ? ` (${line.variant_name})` : ''}
                </span>
                {onUpdateLineNote ? (
                  <button
                    type="button"
                    title={lineNote ? 'Edit note' : 'Add note'}
                    onClick={() => {
                      setEditingNoteKey(key);
                      setDraftNote(lineNote);
                    }}
                    className="shrink-0 rounded border border-emerald-200 p-0.5 text-emerald-700"
                  >
                    <MessageSquare className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
              {lineNote && !isEditing ? (
                <p className="pl-2 text-[10px] italic text-emerald-700">↳ {lineNote}</p>
              ) : null}
              {isEditing ? (
                <div className="mt-1 space-y-1 pl-2">
                  <input
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder="Item note"
                    maxLength={500}
                    className="h-7 w-full rounded border border-amber-200 px-2 text-[11px]"
                    autoFocus
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateLineNote?.(key, draftNote);
                        setEditingNoteKey(null);
                        setDraftNote('');
                      }}
                      className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteKey(null);
                        setDraftNote('');
                      }}
                      className="rounded border border-amber-200 px-2 py-0.5 text-[10px] text-amber-900"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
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
