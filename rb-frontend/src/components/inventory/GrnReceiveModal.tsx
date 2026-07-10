import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { createGrn } from '@/services/inventoryApi';
import type { PurchaseOrder } from '@/types/inventory';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: number;
  purchaseOrder: PurchaseOrder | null;
  onSaved: () => void;
};

export default function GrnReceiveModal({
  open,
  onOpenChange,
  restaurantId,
  purchaseOrder,
  onSaved,
}: Props) {
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<Record<number, { received: string; rejected: string; reason: string }>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !purchaseOrder) return;
    setNotes('');
    setRows(
      Object.fromEntries(
        purchaseOrder.lines.map((line) => [
          line.id,
          { received: line.pending_qty !== '0.000' ? line.pending_qty : '', rejected: '', reason: '' },
        ]),
      ),
    );
  }, [open, purchaseOrder]);

  const handleSubmit = async () => {
    if (!purchaseOrder) return;
    const lines = purchaseOrder.lines
      .map((line) => {
        const row = rows[line.id];
        if (!row) return null;
        const received = row.received.trim();
        const rejected = row.rejected.trim();
        if (!received && !rejected) return null;
        return {
          po_line_id: line.id,
          received_qty: received || '0',
          rejected_qty: rejected || '0',
          rejection_reason: row.reason.trim(),
        };
      })
      .filter(Boolean) as Array<{
      po_line_id: number;
      received_qty: string;
      rejected_qty: string;
      rejection_reason: string;
    }>;

    if (lines.length === 0) {
      toast.error('Enter received or rejected quantity for at least one line');
      return;
    }

    setSaving(true);
    try {
      await createGrn(restaurantId, purchaseOrder.id, { notes: notes.trim(), lines });
      toast.success('Goods receipt recorded');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record GRN');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record goods receipt — PO #{purchaseOrder?.id}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {purchaseOrder?.lines.map((line) => (
            <div key={line.id} className="rounded-lg border border-slate-200 p-3">
              <p className="font-medium text-slate-800">{line.inventory_item_name}</p>
              <p className="mb-3 text-xs text-slate-500">
                Ordered {line.ordered_qty} · Received {line.received_qty} · Pending {line.pending_qty}
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Received qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.001"
                    className="h-11 text-base"
                    value={rows[line.id]?.received ?? ''}
                    onChange={(e) =>
                      setRows((prev) => ({
                        ...prev,
                        [line.id]: { ...prev[line.id], received: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label>Rejected qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.001"
                    className="h-11 text-base"
                    value={rows[line.id]?.rejected ?? ''}
                    onChange={(e) =>
                      setRows((prev) => ({
                        ...prev,
                        [line.id]: { ...prev[line.id], rejected: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label>Rejection reason</Label>
                  <Input
                    value={rows[line.id]?.reason ?? ''}
                    onChange={(e) =>
                      setRows((prev) => ({
                        ...prev,
                        [line.id]: { ...prev[line.id], reason: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          ))}
          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={saving}>
            {saving ? 'Saving…' : 'Record GRN'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
