import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import GrnReceiveModal from '@/components/inventory/GrnReceiveModal';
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
  return 'slate';
};

/** Orders tab content for Purchasing page. */
export const PurchasingOrdersPanel = () => {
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
    <>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              asChild
            >
              <Link to="/restaurant-panel/inventory/purchasing?tab=received">Received</Link>
            </Button>
            <Button
              size="sm"
              className="ml-auto h-8 bg-[#FF5722] hover:bg-[#E64A19]"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              New PO
            </Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-[#FF5722]" />
            </div>
          ) : orders.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white px-3 py-8 text-center text-sm text-slate-500">
              No purchase orders yet. Create a draft PO to get started.
            </p>
          ) : (
            <div className="max-h-[min(70vh,720px)] overflow-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="whitespace-nowrap px-2 py-1.5">PO</th>
                    <th className="whitespace-nowrap px-2 py-1.5">Vendor</th>
                    <th className="whitespace-nowrap px-2 py-1.5 text-right">Lines</th>
                    <th className="whitespace-nowrap px-2 py-1.5">Status</th>
                    <th className="hidden whitespace-nowrap px-2 py-1.5 sm:table-cell">Date</th>
                    <th className="w-40 px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((po) => (
                    <tr key={po.id} className="border-b border-slate-50 hover:bg-slate-50/80">
                      <td className="px-2 py-1.5 font-medium text-slate-900">#{po.id}</td>
                      <td className="max-w-[160px] truncate px-2 py-1.5">{po.vendor_name}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help underline decoration-dotted">
                                {po.lines.length}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs space-y-0.5 text-xs">
                              {po.lines.map((line) => (
                                <div key={line.id}>
                                  {line.inventory_item_name}: {line.received_qty}/
                                  {line.ordered_qty} {line.inventory_item_unit}
                                </div>
                              ))}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </td>
                      <td className="px-2 py-1.5">
                        <StatusPill tone={poTone(po.status)} label={po.status.replace(/_/g, ' ')} />
                      </td>
                      <td className="hidden whitespace-nowrap px-2 py-1.5 text-slate-500 sm:table-cell">
                        {format(new Date(po.created_at), 'dd MMM yy')}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <div className="inline-flex gap-1">
                          {po.status === 'draft' ? (
                            <Button
                              size="sm"
                              className="h-7 bg-[#FF5722] px-2 text-xs hover:bg-[#E64A19]"
                              onClick={() => void handleSend(po)}
                            >
                              Send
                            </Button>
                          ) : null}
                          {po.status === 'sent' || po.status === 'partially_received' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setActivePo(po);
                                setGrnOpen(true);
                              }}
                            >
                              GRN
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
    </>
  );
};

export default PurchasingOrdersPanel;
