import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import GrnReceiveModal from '@/components/inventory/GrnReceiveModal';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  createPurchaseOrder,
  getItems,
  listPurchaseOrders,
  listVendors,
  sendPurchaseOrder,
} from '@/services/inventoryApi';
import type { InventoryItem, POStatus, PurchaseOrder, Vendor } from '@/types/inventory';

const poTone = (status: POStatus) => {
  if (status === 'received') return 'green';
  if (status === 'partially_received') return 'amber';
  if (status === 'cancelled') return 'red';
  if (status === 'sent') return 'blue';
  return 'gray';
};

const PurchaseOrdersPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [grnOpen, setGrnOpen] = useState(false);
  const [activePo, setActivePo] = useState<PurchaseOrder | null>(null);
  const [saving, setSaving] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lineItemId, setLineItemId] = useState('');
  const [lineQty, setLineQty] = useState('');
  const [lineRate, setLineRate] = useState('');
  const [draftLines, setDraftLines] = useState<
    Array<{ inventory_item: number; name: string; ordered_qty: string; rate: string }>
  >([]);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const [poRows, vendorRows, itemRows] = await Promise.all([
        listPurchaseOrders(restaurantId, branchId),
        listVendors(restaurantId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setOrders(poRows);
      setVendors(vendorRows);
      setItems(itemRows);
    } catch {
      toast.error('Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => String(vendor.id) === vendorId) ?? null,
    [vendors, vendorId],
  );

  const addLine = () => {
    if (!lineItemId || !lineQty) {
      toast.error('Select item and quantity');
      return;
    }
    const item = items.find((row) => String(row.id) === lineItemId);
    if (!item) return;
    if (draftLines.some((row) => row.inventory_item === item.id)) {
      toast.error('Item already added');
      return;
    }
    const preferred = selectedVendor?.items.find((row) => row.inventory_item === item.id);
    setDraftLines((rows) => [
      ...rows,
      {
        inventory_item: item.id,
        name: item.name,
        ordered_qty: lineQty,
        rate: lineRate || preferred?.rate || item.cost_per_unit,
      },
    ]);
    setLineItemId('');
    setLineQty('');
    setLineRate('');
  };

  const handleCreate = async () => {
    if (!restaurantId || !branchId || !vendorId || draftLines.length === 0) {
      toast.error('Vendor and at least one line are required');
      return;
    }
    setSaving(true);
    try {
      await createPurchaseOrder(restaurantId, {
        branch: branchId,
        vendor: Number(vendorId),
        expected_delivery_date: expectedDate || null,
        notes: notes.trim(),
        lines: draftLines.map((line) => ({
          inventory_item: line.inventory_item,
          ordered_qty: line.ordered_qty,
          rate: line.rate,
        })),
      });
      toast.success('Purchase order created');
      setCreateOpen(false);
      setVendorId('');
      setExpectedDate('');
      setNotes('');
      setDraftLines([]);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create PO');
    } finally {
      setSaving(false);
    }
  };

  const handleSend = async (po: PurchaseOrder) => {
    if (!restaurantId) return;
    try {
      await sendPurchaseOrder(restaurantId, po.id);
      toast.success('Purchase order sent');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send PO');
    }
  };

  return (
    <InventoryBranchGate moduleLabel="purchase orders">
      <OwnerPanelLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Purchase orders</h1>
              <p className="text-sm text-slate-500">Create POs and record goods receipt (GRN)</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <Link to="/restaurant-panel/inventory/po-variance">PO vs GRN report</Link>
              </Button>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                New PO
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : orders.length === 0 ? (
            <p className="text-sm text-slate-500">No purchase orders yet.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((po) => (
                <div key={po.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">
                        PO #{po.id} · {po.vendor_name}
                      </p>
                      <p className="text-sm text-slate-500">
                        {format(new Date(po.created_at), 'dd MMM yyyy')} · {po.lines.length} line(s)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={poTone(po.status)} label={po.status.replace(/_/g, ' ')} />
                      {po.status === 'draft' && (
                        <Button size="sm" onClick={() => void handleSend(po)}>
                          Send PO
                        </Button>
                      )}
                      {(po.status === 'sent' || po.status === 'partially_received') && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActivePo(po);
                            setGrnOpen(true);
                          }}
                        >
                          Record GRN
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
                    {po.lines.map((line) => (
                      <div key={line.id} className="flex justify-between gap-2 py-1">
                        <span>{line.inventory_item_name}</span>
                        <span>
                          {line.received_qty}/{line.ordered_qty} {line.inventory_item_unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>New purchase order</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Vendor</Label>
                <Select value={vendorId} onValueChange={setVendorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    {vendors.map((vendor) => (
                      <SelectItem key={vendor.id} value={String(vendor.id)}>
                        {vendor.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Expected delivery</Label>
                <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <Label>Item</Label>
                  <Select value={lineItemId} onValueChange={setLineItemId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Item" />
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
                  <Label>Qty</Label>
                  <Input value={lineQty} onChange={(e) => setLineQty(e.target.value)} />
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Rate (optional)"
                  value={lineRate}
                  onChange={(e) => setLineRate(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={addLine}>
                  Add line
                </Button>
              </div>
              {draftLines.length > 0 && (
                <div className="rounded-lg bg-slate-50 p-3 text-sm">
                  {draftLines.map((line) => (
                    <div key={line.inventory_item} className="flex justify-between py-1">
                      <span>{line.name}</span>
                      <span>
                        {line.ordered_qty} @ ₹{line.rate}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div>
                <Label>Notes</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => void handleCreate()} disabled={saving}>
                {saving ? 'Creating…' : 'Create draft PO'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <GrnReceiveModal
          open={grnOpen}
          onOpenChange={setGrnOpen}
          restaurantId={restaurantId!}
          purchaseOrder={activePo}
          onSaved={() => void load()}
        />
      </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default PurchaseOrdersPage;
