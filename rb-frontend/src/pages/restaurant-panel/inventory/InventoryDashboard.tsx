import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, ArrowLeftRight, Package, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import StockInModal from '@/components/inventory/StockInModal';
import WastageModal from '@/components/inventory/WastageModal';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  invEmpty,
  invTable,
  invTableWrap,
  invTd,
  invTdNum,
  invTh,
  invThNum,
  invThead,
  invToolbar,
  inventoryTxTone,
  posOrangeBtn,
} from '@/lib/inventoryUi';
import { getDashboard, getItems } from '@/services/inventoryApi';
import type { InventoryItem, LowStockAlert, StockTransaction } from '@/types/inventory';

/** Overview tab — low stock first, dense KPIs, compact recent ledger. */
export const StockOverviewPanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [totalItems, setTotalItems] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [pendingTransfers, setPendingTransfers] = useState(0);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [recentTx, setRecentTx] = useState<StockTransaction[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [wastageOpen, setWastageOpen] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [dash, itemList] = await Promise.all([
        getDashboard(restaurantId, branchId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setTotalItems(dash.total_items);
      setLowStockCount(dash.low_stock_count);
      setPendingRequests(dash.pending_purchase_requests);
      setPendingTransfers(dash.pending_transfers ?? 0);
      setAlerts(dash.low_stock_alerts);
      setRecentTx(dash.recent_transactions);
      setItems(itemList);
    } catch {
      setLoadError(true);
      toast.error('Failed to load inventory dashboard');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const outCount = useMemo(
    () =>
      alerts.filter((a) => Number(a.current_qty) <= 0).length ||
      items.filter((i) => Number(i.current_qty) <= 0).length,
    [alerts, items],
  );

  if (loading || loadError) {
    return (
      <InventoryErrorState
        loading={loading}
        message="Failed to load inventory dashboard."
        onRetry={() => void load()}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Low / out strip — first viewport */}
      <div className="rounded-lg border border-red-200 bg-red-50/80">
        <div className={invToolbar + ' border-0 bg-transparent'}>
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <p className="text-sm font-medium text-red-900">
            {lowStockCount} low · {outCount} out
          </p>
          <div className="ml-auto flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => setStockInOpen(true)}
            >
              Stock in
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => setWastageOpen(true)}
            >
              Wastage
            </Button>
            <Button asChild size="sm" className={`h-8 ${posOrangeBtn}`}>
              <Link to="/restaurant-panel/inventory?tab=items&low_stock=true">View low items</Link>
            </Button>
          </div>
        </div>
        {alerts.length === 0 ? (
          <p className="border-t border-red-100 px-3 py-2 text-sm text-slate-600">
            All stock levels are healthy.
          </p>
        ) : (
          <div className="max-h-40 overflow-auto border-t border-red-100">
            <table className={invTable}>
              <thead className={invThead}>
                <tr>
                  <th className={invTh}>Item</th>
                  <th className={invThNum}>Qty</th>
                  <th className={invThNum}>Reorder</th>
                  <th className={`${invTh} w-28`} />
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id} className="bg-white/60">
                    <td className={`${invTd} font-medium text-slate-900`}>{alert.item_name}</td>
                    <td
                      className={`${invTdNum} ${
                        Number(alert.current_qty) <= 0 ? 'font-semibold text-red-700' : ''
                      }`}
                    >
                      {alert.current_qty}
                    </td>
                    <td className={invTdNum}>{alert.reorder_qty}</td>
                    <td className={`${invTd} text-right`}>
                      <Button asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
                        <Link
                          to={`/restaurant-panel/inventory/purchasing?tab=requests&item=${alert.inventory_item}`}
                        >
                          Raise request
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Compact KPI row */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <Package className="h-3.5 w-3.5 text-slate-400" />
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Items</p>
            <p className="text-lg font-semibold leading-none text-slate-900">{totalItems}</p>
          </div>
        </div>
        <Link
          to="/restaurant-panel/inventory?tab=items&low_stock=true"
          className="flex items-center gap-2 rounded-lg border border-red-100 bg-red-50/50 px-2.5 py-2"
        >
          <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Low</p>
            <p className="text-lg font-semibold leading-none text-red-600">{lowStockCount}</p>
          </div>
        </Link>
        <Link
          to="/restaurant-panel/inventory/purchasing?tab=requests&status=pending"
          className="flex items-center gap-2 rounded-lg border border-amber-100 bg-amber-50/40 px-2.5 py-2"
        >
          <ShoppingCart className="h-3.5 w-3.5 text-amber-600" />
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Requests</p>
            <p className="text-lg font-semibold leading-none text-amber-700">{pendingRequests}</p>
          </div>
        </Link>
        <Link
          to="/restaurant-panel/inventory/transfers?status=actionable"
          className="flex items-center gap-2 rounded-lg border border-[#FFCCBC] bg-[#FFF3EE] px-2.5 py-2"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#FF5722]" />
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Transfers</p>
            <p className="text-lg font-semibold leading-none text-[#E64A19]">{pendingTransfers}</p>
          </div>
        </Link>
      </div>

      {/* Recent TX */}
      <section>
        <div className="mb-1.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent movements</h2>
          <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
            <Link to="/restaurant-panel/inventory?tab=history">Full history</Link>
          </Button>
        </div>
        {!recentTx.length ? (
          <p className={invEmpty + ' rounded-lg border border-slate-200 bg-white'}>
            No transactions yet.
          </p>
        ) : (
          <div className={invTableWrap + ' max-h-56'}>
            <table className={invTable}>
              <thead className={invThead}>
                <tr>
                  <th className={invTh}>Item</th>
                  <th className={invTh}>Type</th>
                  <th className={invThNum}>Qty</th>
                  <th className={`${invTh} whitespace-nowrap`}>When</th>
                </tr>
              </thead>
              <tbody>
                {recentTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className={`${invTd} font-medium`}>{tx.inventory_item_name}</td>
                    <td className={invTd}>
                      <StatusPill
                        label={tx.transaction_type}
                        tone={inventoryTxTone(tx.transaction_type)}
                      />
                    </td>
                    <td className={invTdNum}>{tx.quantity}</td>
                    <td className={`${invTd} whitespace-nowrap text-slate-500`}>
                      {format(new Date(tx.created_at), 'dd MMM, HH:mm')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {restaurantId && branchId ? (
        <>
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
        </>
      ) : null}
    </div>
  );
};

export default StockOverviewPanel;
