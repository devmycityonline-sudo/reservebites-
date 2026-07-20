import type { TransactionType } from '@/types/inventory';

/** Shared compact inventory table chrome (POS-aligned). */
export const invTableWrap =
  'max-h-[min(70vh,720px)] overflow-auto rounded-lg border border-slate-200 bg-white';

export const invTable = 'w-full border-collapse text-sm';

export const invThead =
  'sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500';

export const invTh = 'whitespace-nowrap px-2 py-1.5 font-semibold';

export const invThNum = `${invTh} text-right`;

export const invTd = 'border-b border-slate-50 px-2 py-1.5 align-middle';

export const invTdNum = `${invTd} text-right tabular-nums whitespace-nowrap`;

export const invToolbar =
  'flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5';

export const invEmpty = 'px-3 py-8 text-center text-sm text-slate-500';

export const invSection = 'rounded-lg border border-slate-200 bg-white';

export const posOrangeBtn = 'bg-[#FF5722] text-white hover:bg-[#E64A19]';

export function inventoryTxTone(
  type: TransactionType,
): 'green' | 'red' | 'amber' | 'blue' | 'slate' {
  if (type === 'IN' || type === 'REVERSAL') return 'green';
  if (type === 'OUT') return 'amber';
  if (type === 'WASTE') return 'red';
  if (type === 'TRANSFER_IN' || type === 'TRANSFER_OUT') return 'blue';
  if (type === 'ADJUST') return 'slate';
  return 'slate';
}
