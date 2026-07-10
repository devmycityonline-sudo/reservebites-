import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Loader2, Package, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useBranchContext } from '@/hooks/useBranchContext';
import { getDashboard, getItems } from '@/services/inventoryApi';
import type { InventoryItem, LowStockAlert, StockTransaction, TransactionType } from '@/types/inventory';

const txTone = (type: TransactionType) => {
  if (type === 'IN') return 'green';
  if (type === 'WASTE') return 'red';
  if (type === 'ADJUST') return 'amber';
  return 'gray';
};

const InventoryDashboard = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [totalItems, setTotalItems] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [recentTx, setRecentTx] = useState<StockTransaction[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [wastageOpen, setWastageOpen] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const [dash, itemList] = await Promise.all([
        getDashboard(restaurantId, branchId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setTotalItems(dash.total_items);
      setLowStockCount(dash.low_stock_count);
      setPendingRequests(dash.pending_purchase_requests);
      setAlerts(dash.low_stock_alerts);
      setRecentTx(dash.recent_transactions);
      setItems(itemList);
    } catch {
      toast.error('Failed to load inventory dashboard');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <InventoryBranchGate moduleLabel="the inventory dashboard">
      <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Inventory</h1>
            <p className="text-sm text-slate-500">Stock levels, alerts, and recent movements</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setStockInOpen(true)}>
              Stock in (no PO)
            </Button>
            <Button variant="outline" onClick={() => setWastageOpen(true)}>
              Log wastage
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <article className="rounded-2xl border border-sky-100 bg-sky-50/60 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-600">Total active items</p>
                  <Package className="h-5 w-5 text-sky-600" />
                </div>
                <p className="mt-2 text-3xl font-semibold text-sky-700">{totalItems}</p>
              </article>
              <Link
                to="/restaurant-panel/inventory/items?low_stock=true"
                className="rounded-2xl border border-red-100 bg-red-50/60 p-5 shadow-sm transition hover:border-red-200"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-600">Low stock items</p>
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
                <p className="mt-2 text-3xl font-semibold text-red-600">{lowStockCount}</p>
              </Link>
              <Link
                to="/restaurant-panel/inventory/purchase-requests?status=pending"
                className="rounded-2xl border border-amber-100 bg-amber-50/60 p-5 shadow-sm transition hover:border-amber-200"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-600">Pending requests</p>
                  <ShoppingCart className="h-5 w-5 text-amber-600" />
                </div>
                <p className="mt-2 text-3xl font-semibold text-amber-700">{pendingRequests}</p>
              </Link>
              <Link
                to="/restaurant-panel/inventory/transfers"
                className="rounded-2xl border border-violet-100 bg-violet-50/60 p-5 shadow-sm transition hover:border-violet-200 md:col-span-3"
              >
                <p className="text-sm text-slate-600">Inter-branch stock transfers</p>
                <p className="mt-1 text-sm font-medium text-violet-700">Request, approve, and track stock between branches</p>
              </Link>
            </div>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Low stock alerts</h2>
              {!alerts.length ? (
                <p className="mt-3 text-sm text-slate-500">All stock levels are healthy.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50/40 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{alert.item_name}</p>
                        <p className="text-sm text-slate-600">
                          {alert.current_qty} left · reorder at {alert.reorder_qty}
                        </p>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <Link
                          to={`/restaurant-panel/inventory/purchase-requests?item=${alert.inventory_item}`}
                        >
                          Raise request
                        </Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Recent transactions</h2>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/restaurant-panel/inventory/transactions">View all</Link>
                </Button>
              </div>
              {!recentTx.length ? (
                <p className="text-sm text-slate-500">No transactions yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-slate-500">
                        <th className="pb-2 pr-4">Item</th>
                        <th className="pb-2 pr-4">Type</th>
                        <th className="pb-2 pr-4">Qty</th>
                        <th className="pb-2">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTx.map((tx) => (
                        <tr key={tx.id} className="border-b border-slate-50">
                          <td className="py-2 pr-4">{tx.inventory_item_name}</td>
                          <td className="py-2 pr-4">
                            <StatusPill label={tx.transaction_type} tone={txTone(tx.transaction_type)} />
                          </td>
                          <td className="py-2 pr-4">{tx.quantity}</td>
                          <td className="py-2 text-slate-500">
                            {format(new Date(tx.created_at), 'dd MMM, HH:mm')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <StockInModal
        open={stockInOpen}
        onOpenChange={setStockInOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        items={items}
        onSaved={() => void load()}
      />
      <WastageModal
        open={wastageOpen}
        onOpenChange={setWastageOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        items={items}
        onSaved={() => void load()}
      />
    </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default InventoryDashboard;
