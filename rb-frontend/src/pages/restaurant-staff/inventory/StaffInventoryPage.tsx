import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import PurchaseRequestModal from '@/components/inventory/PurchaseRequestModal';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import { AppPageTransition, RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useStaffPermission } from '@/contexts/StaffPermissionContext';
import { useStaffPanelProps } from '@/hooks/useStaffPanelProps';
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

const StaffInventoryPage = () => {
  const panel = useStaffPanelProps('Inventory');
  const { restaurantId, permissions, canAccess } = useStaffPermission();
  const isManager = permissions.pos === true;
  const canInventory = canAccess('inventory');

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [wastageOpen, setWastageOpen] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const itemList = await staffGetItems(restaurantId, { is_active: true });
      setItems(itemList);
      if (isManager) {
        setRequests(await staffGetPurchaseRequests(restaurantId));
      }
    } catch {
      toast.error('Failed to load stock levels');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, isManager]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Stock levels</h1>
              <p className="text-sm text-slate-500">
                {isManager ? 'View stock, log movements, and raise requests' : 'Current inventory levels'}
              </p>
            </div>
            {canInventory ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setWastageOpen(true)}>
                  Log wastage
                </Button>
                {isManager ? (
                  <>
                    <Button variant="outline" onClick={() => setStockInOpen(true)}>
                      Stock in
                    </Button>
                    <Button onClick={() => setRequestOpen(true)}>
                      <Plus className="mr-1 h-4 w-4" /> Raise request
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
                      <th className="px-4 py-3">Current qty</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          No inventory items configured.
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
                              label={item.is_low_stock ? 'Low' : 'OK'}
                              tone={item.is_low_stock ? 'red' : 'green'}
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {isManager && requests.length > 0 ? (
                <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-semibold text-slate-900">Purchase requests</h2>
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
        </div>

        {restaurantId && canInventory ? (
          <>
            <WastageModal
              open={wastageOpen}
              onOpenChange={setWastageOpen}
              restaurantId={restaurantId}
              items={items}
              onSaved={() => void load()}
              staffMode
            />
            {isManager ? (
              <>
                <StockInModal
                  open={stockInOpen}
                  onOpenChange={setStockInOpen}
                  restaurantId={restaurantId}
                  items={items}
                  onSaved={() => void load()}
                  staffMode
                />
                <PurchaseRequestModal
                  open={requestOpen}
                  onOpenChange={setRequestOpen}
                  restaurantId={restaurantId}
                  items={items}
                  onSaved={() => void load()}
                  staffMode
                />
              </>
            ) : null}
          </>
        ) : null}
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default StaffInventoryPage;
