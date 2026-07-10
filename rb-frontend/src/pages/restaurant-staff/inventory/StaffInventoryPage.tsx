import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import PurchaseRequestModal from '@/components/inventory/PurchaseRequestModal';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import { AppPageTransition, RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import StaffBranchGate from '@/components/staff/StaffBranchGate';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useStaffPermission } from '@/contexts/StaffPermissionContext';
import { useStaffPanelProps } from '@/hooks/useStaffPanelProps';
import { isStaffManager } from '@/lib/staffAuth';
import {
  staffGetItems,
  staffGetPurchaseRequests,
} from '@/services/inventoryApi';
import type { InventoryItem, PurchaseRequest } from '@/types/inventory';

const statusTone = (s: string) => {
  if (s === 'approved') return 'green';
  if (s === 'rejected') return 'red';
  return 'amber';
};

const StaffInventoryContent = () => {
  const { restaurantId, branchId, canAccess } = useStaffPermission();
  const canInventory = canAccess('inventory');
  const canManageStock = isStaffManager();

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [wastageOpen, setWastageOpen] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const itemList = await staffGetItems(restaurantId, branchId, { is_active: true });
      setItems(itemList);
      if (canManageStock) {
        setRequests(await staffGetPurchaseRequests(restaurantId, branchId));
      } else {
        setRequests([]);
      }
    } catch {
      toast.error('Failed to load stock levels');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, canManageStock]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Stock levels</h1>
          <p className="text-sm text-slate-500">
            {canManageStock
              ? 'View stock for this branch, log deliveries, wastage, and restock requests'
              : 'Current ingredient levels for your branch'}
          </p>
        </div>
        {canInventory ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setWastageOpen(true)}>
              Log wastage
            </Button>
            {canManageStock ? (
              <>
                <Button variant="outline" onClick={() => setStockInOpen(true)}>
                  Stock in
                </Button>
                <Button onClick={() => setRequestOpen(true)}>
                  <Plus className="mr-1 h-4 w-4" /> Request restock
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-slate-600">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">In stock</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No ingredients set up yet. Your owner can add items from the owner panel.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-50">
                      <td className="px-4 py-3 font-medium">{item.name}</td>
                      <td className="px-4 py-3">{item.unit}</td>
                      <td className="px-4 py-3">
                        {item.current_qty} {item.unit}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={item.is_low_stock ? 'Low stock' : 'OK'}
                          tone={item.is_low_stock ? 'red' : 'green'}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {canManageStock && requests.length > 0 ? (
            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Restock requests</h2>
              <p className="mt-1 text-sm text-slate-500">Pending and recent requests for this branch</p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-slate-500">
                      <th className="pb-2 pr-4">Item</th>
                      <th className="pb-2 pr-4">Qty</th>
                      <th className="pb-2 pr-4">Status</th>
                      <th className="pb-2">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((req) => (
                      <tr key={req.id} className="border-b border-slate-50">
                        <td className="py-2 pr-4">{req.inventory_item_name}</td>
                        <td className="py-2 pr-4">{req.requested_qty}</td>
                        <td className="py-2 pr-4">
                          <StatusPill label={req.status} tone={statusTone(req.status)} />
                        </td>
                        <td className="py-2 text-slate-500">
                          {format(new Date(req.created_at), 'dd MMM yyyy')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      )}

      {restaurantId && branchId && canInventory ? (
        <>
          <WastageModal
            open={wastageOpen}
            onOpenChange={setWastageOpen}
            restaurantId={restaurantId}
            branchId={branchId}
            items={items}
            onSaved={() => void load()}
            staffMode
          />
          {canManageStock ? (
            <>
              <StockInModal
                open={stockInOpen}
                onOpenChange={setStockInOpen}
                restaurantId={restaurantId}
                branchId={branchId}
                items={items}
                onSaved={() => void load()}
                staffMode
              />
              <PurchaseRequestModal
                open={requestOpen}
                onOpenChange={setRequestOpen}
                restaurantId={restaurantId}
                branchId={branchId}
                items={items}
                onSaved={() => void load()}
                staffMode
              />
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
};

const StaffInventoryPage = () => {
  const panel = useStaffPanelProps('Inventory');

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <StaffBranchGate moduleLabel="inventory">
          <StaffInventoryContent />
        </StaffBranchGate>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default StaffInventoryPage;
