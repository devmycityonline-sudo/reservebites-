import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { posPrimaryBtn } from '@/lib/posTheme';import { cn } from '@/lib/utils';
import { posApi } from '@/services/posApi';
import type { TakeawayOrder } from '@/types/order';
import type { SplitBill } from '@/types/pos';

type SplitDraft = {
  label: string;
  allocations: Record<number, number>;
};

type PosSplitBillModalProps = {
  open: boolean;
  order: TakeawayOrder;
  onClose: () => void;
  onAllPaid?: () => void;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

function evenSplitAllocations(
  items: TakeawayOrder['items'],
  splitCount: number,
): Record<number, number>[] {
  const drafts: Record<number, number>[] = Array.from({ length: splitCount }, () => ({}));
  items.forEach((item) => {
    if (item.item_status === 'cancelled') return;
    const base = Math.floor(item.quantity / splitCount);
    let remainder = item.quantity % splitCount;
    for (let i = 0; i < splitCount; i += 1) {
      drafts[i][item.id] = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
  });
  return drafts;
}

function computeSplitSubtotal(order: TakeawayOrder, allocations: Record<number, number>) {
  return Object.entries(allocations).reduce((sum, [id, qty]) => {
    const item = order.items.find((entry) => entry.id === Number(id));
    if (!item) return sum;
    const unit = Number(item.unit_price) + Number(item.addons_total ?? 0);
    return sum + unit * qty;
  }, 0);
}

const PosSplitBillModal = ({ open, order, onClose, onAllPaid }: PosSplitBillModalProps) => {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'builder' | 'pay'>('builder');
  const [splitCount, setSplitCount] = useState(2);
  const [drafts, setDrafts] = useState<SplitDraft[]>([]);
  const [payTarget, setPayTarget] = useState<SplitBill | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'card' | 'upi'>('cash');

  const activeItems = useMemo(
    () => order.items.filter((item) => item.item_status !== 'cancelled'),
    [order.items],
  );

  const splitsQuery = useQuery({
    queryKey: ['pos-split-bills', order.id],
    queryFn: () => posApi.getSplitBills(order.id),
    enabled: open,
  });

  const existingSplits = splitsQuery.data?.splits ?? [];
  const staleAfterAmend = splitsQuery.data?.summary.stale_after_amend ?? order.split_stale_after_amend;

  useEffect(() => {
    if (!open) return;
    if (existingSplits.length > 0 && !staleAfterAmend) {
      setMode('pay');
    } else {
      setMode('builder');
      setDrafts(
        evenSplitAllocations(activeItems, 2).map((allocations, i) => ({
          label: `Guest ${i + 1}`,
          allocations: allocations,
        })),
      );
      setSplitCount(2);
    }
  }, [open, existingSplits.length, staleAfterAmend, activeItems]);

  const allocatedTotals = useMemo(() => {
    const totals: Record<number, number> = {};
    activeItems.forEach((item) => {
      totals[item.id] = 0;
    });
    drafts.forEach((draft) => {
      Object.entries(draft.allocations).forEach(([id, qty]) => {
        totals[Number(id)] = (totals[Number(id)] ?? 0) + qty;
      });
    });
    return totals;
  }, [drafts, activeItems]);

  const validationError = useMemo(() => {
    for (const item of activeItems) {
      const allocated = allocatedTotals[item.id] ?? 0;
      if (allocated < item.quantity) return `${item.menu_item_name}: ${allocated}/${item.quantity} assigned`;
      if (allocated > item.quantity) return `${item.menu_item_name}: over-allocated`;
    }
    return null;
  }, [activeItems, allocatedTotals]);

  const createMutation = useMutation({
    mutationFn: () =>
      posApi.createSplitBills(order.id, {
        splits: drafts.map((draft) => ({
          label: draft.label,
          items: Object.entries(draft.allocations)
            .filter(([, qty]) => qty > 0)
            .map(([order_item_id, quantity]) => ({ order_item_id: Number(order_item_id), quantity })),
        })),
      }),
    onSuccess: (data) => {
      toast.success('Bill split created');
      void queryClient.invalidateQueries({ queryKey: ['pos-split-bills', order.id] });
      setMode('pay');
      if (data.splits[0]) setPayTarget(data.splits[0]);
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Split failed'),
  });

  const payMutation = useMutation({
    mutationFn: (payload: { amount: number; method: 'cash' | 'card' | 'upi' }) =>
      posApi.addSplitBillPayment(payTarget!.id, payload),
    onSuccess: (data) => {
      toast.success('Payment recorded');
      void queryClient.invalidateQueries({ queryKey: ['pos-split-bills', order.id] });
      setPayTarget(data.split_bill);
      if (data.split_bill.status === 'paid') {
        void splitsQuery.refetch().then((res) => {
          if (res.data?.summary.all_paid) {
            onAllPaid?.();
            toast.success('All splits paid — order complete');
          }
        });
      }
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Payment failed'),
  });

  const setAllocation = (splitIdx: number, itemId: number, qty: number) => {
    setDrafts((prev) =>
      prev.map((draft, i) =>
        i === splitIdx
          ? { ...draft, allocations: { ...draft.allocations, [itemId]: Math.max(0, qty) } }
          : draft,
      ),
    );
  };

  const addSplit = () => {
    if (splitCount >= 8) return;
    const next = splitCount + 1;
    setSplitCount(next);
    setDrafts((prev) => [...prev, { label: `Guest ${next}`, allocations: {} }]);
  };

  const applyEvenSplit = () => {
    const allocs = evenSplitAllocations(activeItems, splitCount);
    setDrafts(allocs.map((allocations, i) => ({ label: `Guest ${i + 1}`, allocations })));
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="flex max-h-[96dvh] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-0 overflow-hidden border-orange-100 p-0 sm:max-h-[90vh] sm:w-full [&>button]:right-3 [&>button]:top-3 [&>button]:z-10"
      >
        <div className="shrink-0 border-b px-4 py-3 pr-12">
          <DialogTitle className="text-lg font-bold">Split Bill</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {order.order_number} · Table {order.table_number}
          </DialogDescription>
        </div>
        {staleAfterAmend ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
            Order was amended after split. Please re-split to reflect updated items.
          </div>
        ) : null}

        {mode === 'builder' ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              <button type="button" onClick={applyEvenSplit} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">
                Even Split
              </button>
              <button type="button" onClick={addSplit} disabled={splitCount >= 8} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">
                <Plus className="mr-1 inline h-3.5 w-3.5" />
                Add Split
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {drafts.map((draft, splitIdx) => (
                <div key={splitIdx} className="rounded-xl border border-orange-100 p-3">
                  <input
                    value={draft.label}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((entry, i) => (i === splitIdx ? { ...entry, label: e.target.value } : entry)),
                      )
                    }
                    className="mb-2 w-full rounded-lg border px-2 py-1 text-sm font-semibold"
                  />
                  {activeItems.map((item) => (
                    <div key={item.id} className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 truncate">{item.menu_item_name}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" className="rounded border px-1" onClick={() => setAllocation(splitIdx, item.id, (draft.allocations[item.id] ?? 0) - 1)}>
                          −
                        </button>
                        <span className="w-4 text-center">{draft.allocations[item.id] ?? 0}</span>
                        <button type="button" className="rounded border px-1" onClick={() => setAllocation(splitIdx, item.id, (draft.allocations[item.id] ?? 0) + 1)}>
                          +
                        </button>
                        <span className="text-slate-400">/ {item.quantity}</span>
                      </div>
                    </div>
                  ))}
                  <p className="text-right text-sm font-bold text-[#FF5722]">
                    {formatRupee(computeSplitSubtotal(order, draft.allocations))}
                  </p>
                </div>
              ))}
            </div>

            {validationError ? (
              <p className="mt-3 text-xs font-medium text-amber-700">{validationError}</p>
            ) : (
              <p className="mt-3 text-xs text-emerald-700">All items fully allocated</p>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-3">
            {(existingSplits.length ? existingSplits : splitsQuery.data?.splits ?? []).map((split) => (
              <button
                key={split.id}
                type="button"
                disabled={Boolean(staleAfterAmend)}
                onClick={() => {
                  setPayTarget(split);
                  setPayAmount(String(split.balance_due ?? split.total));
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl border p-3 text-left',
                  split.status === 'paid' ? 'border-emerald-200 bg-emerald-50' : 'border-orange-100',
                  payTarget?.id === split.id && 'ring-2 ring-[#FF5722]',
                )}
              >
                <div>
                  <p className="font-semibold">Bill {split.split_index} — {split.label}</p>
                  <p className="text-xs text-slate-500">{formatRupee(Number(split.total))}</p>
                </div>
                {split.status === 'paid' ? (
                  <span className="text-xs font-bold text-emerald-700"><CheckCircle2 className="mr-1 inline h-4 w-4" />PAID</span>
                ) : (
                  <span className="text-xs font-bold text-amber-700">UNPAID</span>
                )}
              </button>
            ))}

            {payTarget && payTarget.status !== 'paid' && !staleAfterAmend ? (
              <div className="rounded-xl border border-orange-100 p-3">
                <p className="text-xs font-bold text-[#FF5722]">Collect — {payTarget.label}</p>
                <div className="mt-2 flex gap-2">
                  {(['cash', 'card', 'upi'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPayMethod(m);
                        payMutation.mutate({
                          amount: Number(payTarget.balance_due ?? payTarget.total),
                          method: m,
                        });
                      }}
                      disabled={payMutation.isPending}
                      className="flex-1 rounded-lg border py-2 text-xs font-semibold uppercase"
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="flex-1 rounded-lg border px-2 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={payMutation.isPending}
                    onClick={() => payMutation.mutate({ amount: Number(payAmount), method: payMethod })}
                    className={cn('rounded-lg px-4 py-2 text-xs font-bold text-white', posPrimaryBtn)}
                  >
                    {payMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
                  </button>
                </div>
              </div>
            ) : null}

            {splitsQuery.data?.summary.all_paid ? (
              <div className="rounded-xl bg-emerald-100 px-3 py-2 text-center text-sm font-bold text-emerald-800">
                All splits paid ✓
              </div>
            ) : null}
          </div>
        )}

        <div className="border-t p-4">
          {mode === 'builder' ? (
            <button
              type="button"
              disabled={Boolean(validationError) || createMutation.isPending || drafts.length < 2}
              onClick={() => createMutation.mutate()}
              className={cn('w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60', posPrimaryBtn)}
            >
              {createMutation.isPending ? 'Creating split…' : 'Confirm Split'}
            </button>
          ) : staleAfterAmend ? (
            <button type="button" onClick={() => setMode('builder')} className={cn('w-full rounded-xl py-2.5 text-sm font-bold text-white', posPrimaryBtn)}>
              Re-split bill
            </button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
};
export default PosSplitBillModal;
