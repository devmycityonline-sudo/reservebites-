import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  approveTransfer,
  cancelTransfer,
  createTransfer,
  getItems,
  getTransfers,
  receiveTransfer,
  rejectTransfer,
  sendTransfer,
} from '@/services/inventoryApi';
import { getBranches } from '@/services/restaurantService';
import type { Branch } from '@/types/restaurant';
import type { InventoryItem, StockTransfer, TransferStatus } from '@/types/inventory';
import { TRANSFER_STATUS_LABELS } from '@/types/inventory';

type DirectionFilter = 'all' | 'incoming' | 'outgoing';
type StatusFilter = 'all' | TransferStatus;

const statusTone = (status: TransferStatus) => {
  if (status === 'received') return 'green';
  if (status === 'rejected' || status === 'cancelled') return 'red';
  if (status === 'in_transit' || status === 'approved') return 'sky';
  return 'amber';
};

const StockTransfersPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [direction, setDirection] = useState<DirectionFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [actionTransfer, setActionTransfer] = useState<StockTransfer | null>(null);
  const [actionMode, setActionMode] = useState<'send' | 'receive' | null>(null);
  const [lineQty, setLineQty] = useState<Record<number, string>>({});
  const [createForm, setCreateForm] = useState({
    source_branch: '',
    destination_branch: '',
    inventory_item: '',
    quantity: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const [transferList, branchList] = await Promise.all([
        getTransfers(restaurantId, {
          branch_id: branchId ?? undefined,
          direction: direction === 'all' ? undefined : direction,
          status: statusFilter === 'all' ? undefined : statusFilter,
        }),
        getBranches(restaurantId),
      ]);
      setTransfers(transferList);
      setBranches(branchList);
      if (branchId) {
        setItems(await getItems(restaurantId, branchId, { is_active: true }));
      }
    } catch {
      toast.error('Failed to load stock transfers');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, direction, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const otherBranches = useMemo(
    () => branches.filter((b) => b.id !== branchId),
    [branches, branchId],
  );

  const openSendReceive = (transfer: StockTransfer, mode: 'send' | 'receive') => {
    setActionTransfer(transfer);
    setActionMode(mode);
    const defaults: Record<number, string> = {};
    for (const line of transfer.lines) {
      if (mode === 'send') {
        defaults[line.id] = line.quantity_requested;
      } else {
        defaults[line.id] = line.quantity_sent ?? line.quantity_requested;
      }
    }
    setLineQty(defaults);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurantId || !branchId) return;
    if (!createForm.source_branch || !createForm.inventory_item || !createForm.quantity) {
      toast.error('Source branch, item, and quantity are required');
      return;
    }
    setSaving(true);
    try {
      await createTransfer(restaurantId, {
        source_branch: Number(createForm.source_branch),
        destination_branch: branchId,
        notes: createForm.notes,
        lines: [
          {
            inventory_item: Number(createForm.inventory_item),
            quantity_requested: createForm.quantity,
          },
        ],
      });
      toast.success('Transfer request created');
      setCreateOpen(false);
      setCreateForm({
        source_branch: '',
        destination_branch: '',
        inventory_item: '',
        quantity: '',
        notes: '',
      });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create transfer');
    } finally {
      setSaving(false);
    }
  };

  const handleActionQty = async () => {
    if (!restaurantId || !actionTransfer || !actionMode) return;
    setSaving(true);
    try {
      const lines = actionTransfer.lines.map((line) => ({
        line_id: line.id,
        quantity: lineQty[line.id] ?? '0',
      }));
      if (actionMode === 'send') {
        await sendTransfer(restaurantId, actionTransfer.id, lines);
        toast.success('Transfer dispatched');
      } else {
        await receiveTransfer(restaurantId, actionTransfer.id, lines);
        toast.success('Transfer received');
      }
      setActionTransfer(null);
      setActionMode(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  const runSimpleAction = async (
    transfer: StockTransfer,
    action: 'approve' | 'reject' | 'cancel',
  ) => {
    if (!restaurantId) return;
    try {
      if (action === 'approve') await approveTransfer(restaurantId, transfer.id);
      if (action === 'reject') await rejectTransfer(restaurantId, transfer.id);
      if (action === 'cancel') await cancelTransfer(restaurantId, transfer.id);
      toast.success(`Transfer ${action}${action === 'cancel' ? 'led' : 'd'}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  return (
    <InventoryBranchGate moduleLabel="stock transfers">
      <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Stock transfers</h1>
            <p className="text-sm text-slate-500">Move stock between branches with approval workflow</p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> Request stock
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'incoming', 'outgoing'] as DirectionFilter[]).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={direction === tab ? 'default' : 'outline'}
              onClick={() => setDirection(tab)}
            >
              {tab === 'all' ? 'All' : tab === 'incoming' ? 'Incoming' : 'Outgoing'}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            ['all', 'requested', 'approved', 'in_transit', 'received', 'rejected', 'cancelled'] as StatusFilter[]
          ).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={statusFilter === tab ? 'secondary' : 'ghost'}
              onClick={() => setStatusFilter(tab)}
            >
              {tab === 'all' ? 'Any status' : TRANSFER_STATUS_LABELS[tab]}
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : !transfers.length ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-slate-500 shadow-sm">
            No transfers match your filters.
          </div>
        ) : (
          <div className="space-y-3">
            {transfers.map((transfer) => {
              const isSource = transfer.source_branch === branchId;
              const isDestination = transfer.destination_branch === branchId;
              return (
                <article
                  key={transfer.id}
                  className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold text-slate-900">
                          #{transfer.id} {transfer.source_branch_name} → {transfer.destination_branch_name}
                        </h2>
                        <StatusPill
                          label={TRANSFER_STATUS_LABELS[transfer.status]}
                          tone={statusTone(transfer.status)}
                        />
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        Requested {format(new Date(transfer.requested_at), 'dd MMM yyyy, HH:mm')} by{' '}
                        {transfer.requested_by_name}
                      </p>
                      {transfer.notes ? (
                        <p className="mt-2 text-sm text-slate-600">{transfer.notes}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {transfer.status === 'requested' && isSource ? (
                        <>
                          <Button size="sm" onClick={() => void runSimpleAction(transfer, 'approve')}>
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void runSimpleAction(transfer, 'reject')}
                          >
                            Reject
                          </Button>
                        </>
                      ) : null}
                      {transfer.status === 'requested' && isDestination ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void runSimpleAction(transfer, 'cancel')}
                        >
                          Cancel
                        </Button>
                      ) : null}
                      {transfer.status === 'approved' && isSource ? (
                        <Button size="sm" onClick={() => openSendReceive(transfer, 'send')}>
                          Dispatch
                        </Button>
                      ) : null}
                      {transfer.status === 'in_transit' && isDestination ? (
                        <Button size="sm" onClick={() => openSendReceive(transfer, 'receive')}>
                          Receive
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-4 space-y-2 border-t border-slate-50 pt-3 text-sm">
                    {transfer.lines.map((line) => (
                      <li key={line.id} className="flex flex-wrap justify-between gap-2 text-slate-700">
                        <span>
                          {line.inventory_item_name} — req {line.quantity_requested} {line.inventory_item_unit}
                        </span>
                        <span className="text-slate-500">
                          {line.quantity_sent != null ? `sent ${line.quantity_sent}` : ''}
                          {line.quantity_received != null ? ` · received ${line.quantity_received}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request stock from another branch</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div>
              <Label>Source branch</Label>
              <Select
                value={createForm.source_branch}
                onValueChange={(v) => setCreateForm((f) => ({ ...f, source_branch: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select source" />
                </SelectTrigger>
                <SelectContent>
                  {otherBranches.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Item</Label>
              <Select
                value={createForm.inventory_item}
                onValueChange={(v) => setCreateForm((f) => ({ ...f, inventory_item: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select item" />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="transfer-qty">Quantity requested</Label>
              <Input
                id="transfer-qty"
                type="number"
                min="0.001"
                step="0.001"
                value={createForm.quantity}
                onChange={(e) => setCreateForm((f) => ({ ...f, quantity: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label htmlFor="transfer-notes">Notes</Label>
              <Textarea
                id="transfer-notes"
                value={createForm.notes}
                onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Submitting…' : 'Submit request'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(actionTransfer && actionMode)}
        onOpenChange={(open) => {
          if (!open) {
            setActionTransfer(null);
            setActionMode(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionMode === 'send' ? 'Confirm dispatch quantities' : 'Confirm received quantities'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {actionTransfer?.lines.map((line) => (
              <div key={line.id}>
                <Label>
                  {line.inventory_item_name} (requested {line.quantity_requested})
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={lineQty[line.id] ?? ''}
                  onChange={(e) =>
                    setLineQty((prev) => ({ ...prev, [line.id]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setActionTransfer(null);
                setActionMode(null);
              }}
            >
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void handleActionQty()}>
              {saving ? 'Saving…' : actionMode === 'send' ? 'Dispatch' : 'Confirm receipt'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default StockTransfersPage;
