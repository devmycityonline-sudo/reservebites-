import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import InventoryErrorState from '@/components/inventory/InventoryErrorState';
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
  invEmpty,
  invTable,
  invTableWrap,
  invTd,
  invTh,
  invThead,
  invToolbar,
  posOrangeBtn,
} from '@/lib/inventoryUi';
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
type StatusFilter = 'all' | 'actionable' | TransferStatus;
const ACTIONABLE_STATUSES: TransferStatus[] = ['requested', 'approved', 'in_transit'];
const ALL_TRANSFER_STATUSES: TransferStatus[] = [
  'requested',
  'approved',
  'rejected',
  'in_transit',
  'received',
  'cancelled',
];
const statusTone = (status: TransferStatus) => {
  if (status === 'received') return 'green';
  if (status === 'rejected' || status === 'cancelled') return 'red';
  if (status === 'in_transit' || status === 'approved') return 'blue';
  return 'amber';
};
const parseStatusFilter = (param: string | null): StatusFilter => {
  if (!param) return 'actionable';
  if (param === 'all' || param === 'actionable') return param;
  if (ALL_TRANSFER_STATUSES.includes(param as TransferStatus)) return param as TransferStatus;
  return 'actionable';
};
type CreateLine = {
  inventory_item: string;
  quantity: string;
};
const emptyCreateLine = (): CreateLine => ({ inventory_item: '', quantity: '' });
const StockTransfersPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [searchParams] = useSearchParams();
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [destinationItems, setDestinationItems] = useState<InventoryItem[]>([]);
  const [sourceItems, setSourceItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [direction, setDirection] = useState<DirectionFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    parseStatusFilter(searchParams.get('status')),
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [actionTransfer, setActionTransfer] = useState<StockTransfer | null>(null);
  const [actionMode, setActionMode] = useState<'send' | 'receive' | null>(null);
  const [lineQty, setLineQty] = useState<Record<number, string>>({});
  const [createForm, setCreateForm] = useState({
    source_branch: '',
    notes: '',
  });
  const [createLines, setCreateLines] = useState<CreateLine[]>([emptyCreateLine()]);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [transferList, branchList] = await Promise.all([
        getTransfers(restaurantId, {
          branch_id: branchId ?? undefined,
          direction: direction === 'all' ? undefined : direction,
          status:
            statusFilter === 'all' || statusFilter === 'actionable'
              ? undefined
              : statusFilter,
        }),
        getBranches(restaurantId),
      ]);
      setTransfers(transferList);
      setBranches(branchList);
      if (branchId) {
        setDestinationItems(await getItems(restaurantId, branchId, { is_active: true }));
      }
    } catch {
      setLoadError(true);
      toast.error('Failed to load stock transfers');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, direction, statusFilter]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!restaurantId || !createForm.source_branch) {
      setSourceItems([]);
      return;
    }
    const sourceBranchId = Number(createForm.source_branch);
    if (!Number.isFinite(sourceBranchId)) return;
    let cancelled = false;
    void getItems(restaurantId, sourceBranchId, { is_active: true })
      .then((items) => {
        if (!cancelled) setSourceItems(items);
      })
      .catch(() => {
        if (!cancelled) {
          setSourceItems([]);
          toast.error('Failed to load source branch items');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId, createForm.source_branch]);
  const otherBranches = useMemo(
    () => branches.filter((b) => b.id !== branchId),
    [branches, branchId],
  );
  const catalogItems = sourceItems.length > 0 ? sourceItems : destinationItems;
  const displayedTransfers = useMemo(() => {
    if (statusFilter !== 'actionable') return transfers;
    return transfers.filter((t) => ACTIONABLE_STATUSES.includes(t.status));
  }, [transfers, statusFilter]);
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
  const resetCreateForm = () => {
    setCreateForm({ source_branch: '', notes: '' });
    setCreateLines([emptyCreateLine()]);
    setSourceItems([]);
  };
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurantId || !branchId) return;
    if (!createForm.source_branch) {
      toast.error('Source branch is required');
      return;
    }
    const validLines = createLines.filter((line) => line.inventory_item && line.quantity);
    if (!validLines.length) {
      toast.error('Add at least one item with quantity');
      return;
    }
    setSaving(true);
    try {
      await createTransfer(restaurantId, {
        source_branch: Number(createForm.source_branch),
        destination_branch: branchId,
        notes: createForm.notes,
        lines: validLines.map((line) => ({
          inventory_item: Number(line.inventory_item),
          quantity_requested: line.quantity,
        })),
      });
      toast.success('Transfer request created');
      setCreateOpen(false);
      resetCreateForm();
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
  const canCancel = (transfer: StockTransfer, isSource: boolean, isDestination: boolean) =>
    ACTIONABLE_STATUSES.includes(transfer.status) && (isSource || isDestination);
  const formatLinesSummary = (transfer: StockTransfer) =>
    transfer.lines
      .map(
        (line) =>
          `${line.inventory_item_name} (${line.quantity_requested} ${line.inventory_item_unit})`,
      )
      .join('; ');
  return (
    <InventoryBranchGate moduleLabel="stock transfers">
      <OwnerPanelLayout>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold text-slate-900">Stock transfers</h1>
            <Button size="sm" className={`h-8 ${posOrangeBtn}`} onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Request stock
            </Button>
          </div>
          <div className={invToolbar}>
            <div className="flex flex-wrap gap-1">
              {(['all', 'incoming', 'outgoing'] as DirectionFilter[]).map((tab) => (
                <Button
                  key={tab}
                  size="sm"
                  variant={direction === tab ? 'default' : 'outline'}
                  className={`h-7 px-2.5 text-xs ${direction === tab ? posOrangeBtn : ''}`}
                  onClick={() => setDirection(tab)}
                >
                  {tab === 'all' ? 'All' : tab === 'incoming' ? 'Incoming' : 'Outgoing'}
                </Button>
              ))}
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as StatusFilter)}
            >
              <SelectTrigger className="ml-auto h-8 w-[160px] text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="actionable">Needs action</SelectItem>
                <SelectItem value="all">Any status</SelectItem>
                {ALL_TRANSFER_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {TRANSFER_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {loading || loadError ? (
            <InventoryErrorState
              loading={loading}
              message="Failed to load stock transfers."
              onRetry={() => void load()}
            />
          ) : !displayedTransfers.length ? (
            <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
              No transfers match your filters.
            </p>
          ) : (
            <div className={invTableWrap}>
              <table className={`${invTable} min-w-[720px]`}>
                <thead className={invThead}>
                  <tr>
                    <th className={invTh}>ID</th>
                    <th className={invTh}>Route</th>
                    <th className={invTh}>Status</th>
                    <th className={invTh}>Requested</th>
                    <th className={invTh}>Items</th>
                    <th className={`${invTh} min-w-[140px]`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedTransfers.map((transfer) => {
                    const isSource = transfer.source_branch === branchId;
                    const isDestination = transfer.destination_branch === branchId;
                    return (
                      <tr key={transfer.id} className="hover:bg-slate-50/80">
                        <td className={`${invTd} font-medium text-slate-900`}>#{transfer.id}</td>
                        <td className={`${invTd} whitespace-nowrap text-slate-700`}>
                          {transfer.source_branch_name} → {transfer.destination_branch_name}
                        </td>
                        <td className={invTd}>
                          <StatusPill
                            label={TRANSFER_STATUS_LABELS[transfer.status]}
                            tone={statusTone(transfer.status)}
                          />
                        </td>
                        <td className={`${invTd} whitespace-nowrap text-slate-600`}>
                          <div className="text-sm">
                            {format(new Date(transfer.requested_at), 'dd MMM yyyy, HH:mm')}
                          </div>
                          <div className="text-[11px] text-slate-400">{transfer.requested_by_name}</div>
                        </td>
                        <td className={`${invTd} max-w-[200px] text-slate-600`}>
                          <span className="line-clamp-2 text-sm" title={formatLinesSummary(transfer)}>
                            {formatLinesSummary(transfer)}
                          </span>
                          {transfer.notes ? (
                            <span className="mt-0.5 block text-[11px] text-slate-400">
                              {transfer.notes}
                            </span>
                          ) : null}
                        </td>
                        <td className={invTd}>
                          <div className="flex flex-wrap gap-1">
                            {transfer.status === 'requested' && isSource ? (
                              <>
                                <Button
                                  size="sm"
                                  className={`h-7 px-2 text-xs ${posOrangeBtn}`}
                                  onClick={() => void runSimpleAction(transfer, 'approve')}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => void runSimpleAction(transfer, 'reject')}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : null}
                            {canCancel(transfer, isSource, isDestination) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => void runSimpleAction(transfer, 'cancel')}
                              >
                                Cancel
                              </Button>
                            ) : null}
                            {transfer.status === 'approved' && isSource ? (
                              <Button
                                size="sm"
                                className={`h-7 px-2 text-xs ${posOrangeBtn}`}
                                onClick={() => openSendReceive(transfer, 'send')}
                              >
                                Dispatch
                              </Button>
                            ) : null}
                            {transfer.status === 'in_transit' && isDestination ? (
                              <Button
                                size="sm"
                                className={`h-7 px-2 text-xs ${posOrangeBtn}`}
                                onClick={() => openSendReceive(transfer, 'receive')}
                              >
                                Receive
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Dialog
          open={createOpen}
          onOpenChange={(open) => {
            setCreateOpen(open);
            if (!open) resetCreateForm();
          }}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Request stock from another branch</DialogTitle>
            </DialogHeader>
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <Label>Source branch</Label>
                <Select
                  value={createForm.source_branch}
                  onValueChange={(v) => {
                    setCreateForm((f) => ({ ...f, source_branch: v }));
                    setCreateLines([emptyCreateLine()]);
                  }}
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
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Line items</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCreateLines((lines) => [...lines, emptyCreateLine()])}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add line
                  </Button>
                </div>
                {createLines.map((line, index) => (
                  <div key={index} className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Label className="text-xs text-slate-500">Item</Label>
                      <Select
                        value={line.inventory_item}
                        onValueChange={(v) =>
                          setCreateLines((lines) =>
                            lines.map((row, i) =>
                              i === index ? { ...row, inventory_item: v } : row,
                            ),
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select item" />
                        </SelectTrigger>
                        <SelectContent>
                          {catalogItems.map((item) => (
                            <SelectItem key={item.id} value={String(item.id)}>
                              {item.name} ({item.current_qty} {item.unit})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-28">
                      <Label className="text-xs text-slate-500">Qty</Label>
                      <Input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={line.quantity}
                        onChange={(e) =>
                          setCreateLines((lines) =>
                            lines.map((row, i) =>
                              i === index ? { ...row, quantity: e.target.value } : row,
                            ),
                          )
                        }
                        placeholder="0"
                      />
                    </div>
                    {createLines.length > 1 ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="shrink-0 text-slate-400 hover:text-red-600"
                        onClick={() =>
                          setCreateLines((lines) => lines.filter((_, i) => i !== index))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <div className="w-9 shrink-0" />
                    )}
                  </div>
                ))}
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
                <Button type="submit" className={posOrangeBtn} disabled={saving}>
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
                {actionMode === 'send'
                  ? 'Confirm dispatch quantities'
                  : 'Confirm received quantities'}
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
              <Button className={posOrangeBtn} disabled={saving} onClick={() => void handleActionQty()}>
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
