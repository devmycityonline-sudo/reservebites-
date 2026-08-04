import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Plus } from 'lucide-react';
import { toast } from 'sonner';
import InventoryErrorState from '@/components/inventory/InventoryErrorState';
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
  invEmpty,
  invTable,
  invTableWrap,
  invTd,
  invTdNum,
  invTh,
  invThNum,
  invThead,
  posOrangeBtn,
} from '@/lib/inventoryUi';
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
  const [loadError, setLoadError] = useState(false);
  const [lowOnly, setLowOnly] = useState(false);
  const [wastageOpen, setWastageOpen] = useState(false);
  const [wastageItemId, setWastageItemId] = useState<number | null>(null);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const load = useCallback(async () => {
    if (!restaurantId || !branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const itemList = await staffGetItems(restaurantId, branchId, { is_active: true });
      setItems(itemList);
      if (canManageStock) {
        setRequests(await staffGetPurchaseRequests(restaurantId, branchId));
      } else {
        setRequests([]);
      }
    } catch {
      setLoadError(true);
      toast.error('Failed to load stock levels');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId, canManageStock]);
  useEffect(() => {
    void load();
  }, [load]);
  const lowCount = useMemo(
    () => items.filter((i) => i.is_low_stock || Number(i.current_qty) <= 0).length,
    [items],
  );
  const outCount = useMemo(
    () => items.filter((i) => Number(i.current_qty) <= 0).length,
    [items],
  );
  const displayItems = useMemo(() => {
    const sorted = [...items].sort((a, b) => {
      const aLow = a.is_low_stock || Number(a.current_qty) <= 0 ? 0 : 1;
      const bLow = b.is_low_stock || Number(b.current_qty) <= 0 ? 0 : 1;
      if (aLow !== bLow) return aLow - bLow;
      return a.name.localeCompare(b.name);
    });
    if (!lowOnly) return sorted;
    return sorted.filter((i) => i.is_low_stock || Number(i.current_qty) <= 0);
  }, [items, lowOnly]);
  const openWastage = (itemId?: number) => {
    setWastageItemId(itemId ?? null);
    setWastageOpen(true);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-slate-900">Stock levels</h1>
        {canInventory ? (
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" className="h-8" onClick={() => openWastage()}>
              Log wastage
            </Button>
            {canManageStock ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => setStockInOpen(true)}
                >
                  Stock in
                </Button>
                <Button size="sm" className={`h-8 ${posOrangeBtn}`} onClick={() => setRequestOpen(true)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Request restock
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      {!loading && !loadError ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-100 bg-red-50/70 px-2 py-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
          <p className="text-xs font-medium text-red-800 sm:text-sm">
            {lowCount} low · {outCount} out of stock
          </p>
          <Button
            size="sm"
            variant={lowOnly ? 'default' : 'outline'}
            className={`ml-auto h-7 px-2 text-xs ${lowOnly ? posOrangeBtn : ''}`}
            onClick={() => setLowOnly((v) => !v)}
          >
            {lowOnly ? 'Show all' : 'Show low only'}
          </Button>
        </div>
      ) : null}
      {loading || loadError ? (
        <InventoryErrorState
          loading={loading}
          message="Failed to load stock levels."
          onRetry={() => void load()}
        />
      ) : (
        <>
          <div className={`hidden md:block ${invTableWrap}`}>
            <table className={invTable}>
              <thead className={invThead}>
                <tr>
                  <th className={invTh}>Item</th>
                  <th className={invTh}>Unit</th>
                  <th className={invThNum}>In stock</th>
                  <th className={invTh}>Status</th>
                  {canInventory ? <th className={`${invTh} w-20`} /> : null}
                </tr>
              </thead>
              <tbody>
                {displayItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className={invEmpty}>
                      {lowOnly
                        ? 'No low-stock items right now.'
                        : 'No inventory items set up yet. Your owner can add items from the owner panel.'}
                    </td>
                  </tr>
                ) : (
                  displayItems.map((item) => (
                    <tr
                      key={item.id}
                      className={
                        item.is_low_stock || Number(item.current_qty) <= 0
                          ? 'bg-red-50/40'
                          : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className={`${invTd} font-medium`}>{item.name}</td>
                      <td className={`${invTd} text-slate-600`}>{item.unit}</td>
                      <td className={invTdNum}>
                        {item.current_qty} {item.unit}
                      </td>
                      <td className={invTd}>
                        <StatusPill
                          label={
                            Number(item.current_qty) <= 0
                              ? 'Out'
                              : item.is_low_stock
                                ? 'Low'
                                : 'OK'
                          }
                          tone={
                            Number(item.current_qty) <= 0 || item.is_low_stock ? 'red' : 'green'
                          }
                        />
                      </td>
                      {canInventory ? (
                        <td className={`${invTd} text-right`}>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => openWastage(item.id)}
                          >
                            Wastage
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="space-y-1 md:hidden">
            {displayItems.length === 0 ? (
              <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
                {lowOnly
                  ? 'No low-stock items right now.'
                  : 'No inventory items set up yet. Your owner can add items from the owner panel.'}
              </p>
            ) : (
              displayItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 ${
                    item.is_low_stock || Number(item.current_qty) <= 0
                      ? 'border-red-100 bg-red-50/50'
                      : 'border-slate-100 bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-600">
                      {item.current_qty} {item.unit}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusPill
                      label={
                        Number(item.current_qty) <= 0 ? 'Out' : item.is_low_stock ? 'Low' : 'OK'
                      }
                      tone={Number(item.current_qty) <= 0 || item.is_low_stock ? 'red' : 'green'}
                    />
                    {canInventory ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => openWastage(item.id)}
                      >
                        Wastage
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
          {canManageStock ? (
            <section className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Restock requests
              </p>
              {requests.length === 0 ? (
                <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
                  No restock requests yet for this branch.
                </p>
              ) : (
                <div className={invTableWrap}>
                  <table className={invTable}>
                    <thead className={invThead}>
                      <tr>
                        <th className={invTh}>Item</th>
                        <th className={invThNum}>Qty</th>
                        <th className={invTh}>Status</th>
                        <th className={invTh}>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requests.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/80">
                          <td className={invTd}>{req.inventory_item_name}</td>
                          <td className={invTdNum}>{req.requested_qty}</td>
                          <td className={invTd}>
                            <StatusPill label={req.status} tone={statusTone(req.status)} />
                          </td>
                          <td className={`${invTd} text-slate-500`}>
                            {format(new Date(req.created_at), 'dd MMM yyyy')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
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
            preselectedItemId={wastageItemId}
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
