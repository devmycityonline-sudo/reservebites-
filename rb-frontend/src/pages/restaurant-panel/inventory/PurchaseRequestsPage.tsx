import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import PurchaseRequestModal from '@/components/inventory/PurchaseRequestModal';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
  posOrangeBtn,
} from '@/lib/inventoryUi';
import {
  getItems,
  getPurchaseRequests,
  updatePurchaseRequestStatus,
} from '@/services/inventoryApi';
import type { InventoryItem, PurchaseRequest, PurchaseStatus } from '@/types/inventory';

type FilterTab = 'all' | PurchaseStatus;

const urgencyTone = (u: string) => {
  if (u === 'high') return 'red';
  if (u === 'medium') return 'amber';
  return 'slate';
};

const statusTone = (s: string) => {
  if (s === 'approved') return 'green';
  if (s === 'rejected') return 'red';
  return 'amber';
};

/** Requests tab — dense sticky table; deep-link opens prefilled modal. */
export const PurchasingRequestsPanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<FilterTab>(
    (searchParams.get('status') as FilterTab) || 'all',
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [preselectedItem, setPreselectedItem] = useState<number | null>(
    searchParams.get('item') ? Number(searchParams.get('item')) : null,
  );

  useEffect(() => {
    const itemParam = searchParams.get('item');
    if (!itemParam) return;
    const id = Number(itemParam);
    if (!Number.isFinite(id)) return;
    setPreselectedItem(id);
    setModalOpen(true);
  }, [searchParams]);

  useEffect(() => {
    const status = searchParams.get('status') as FilterTab | null;
    if (status && ['all', 'pending', 'approved', 'rejected'].includes(status)) {
      setFilter(status);
    }
  }, [searchParams]);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [reqs, itemList] = await Promise.all([
        getPurchaseRequests(restaurantId, branchId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setRequests(reqs);
      setItems(itemList);
    } catch {
      setLoadError(true);
      toast.error('Failed to load purchase requests');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const handleStatus = async (id: number, status: 'approved' | 'rejected') => {
    if (!restaurantId || !branchId) return;
    try {
      await updatePurchaseRequestStatus(restaurantId, branchId, id, status);
      toast.success(`Request ${status}`);
      await load();
    } catch {
      toast.error('Failed to update request');
    }
  };

  return (
    <>
      <div className="space-y-2">
        <div className={invToolbar}>
          {(['all', 'pending', 'approved', 'rejected'] as FilterTab[]).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={filter === tab ? 'default' : 'outline'}
              className={`h-8 ${filter === tab ? posOrangeBtn : ''}`}
              onClick={() => setFilter(tab)}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Button>
          ))}
          <Button
            size="sm"
            className={`ml-auto h-8 ${posOrangeBtn}`}
            onClick={() => {
              setPreselectedItem(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> New request
          </Button>
        </div>

        {loading || loadError ? (
          <InventoryErrorState
            loading={loading}
            message="Failed to load purchase requests."
            onRetry={() => void load()}
          />
        ) : (
          <div className={invTableWrap}>
            <table className={invTable}>
              <thead className={invThead}>
                <tr>
                  <th className={invTh}>Item</th>
                  <th className={invThNum}>Qty</th>
                  <th className={invTh}>Urgency</th>
                  <th className={invTh}>Status</th>
                  <th className={`${invTh} hidden md:table-cell`}>By</th>
                  <th className={`${invTh} hidden sm:table-cell`}>Date</th>
                  <th className={`${invTh} w-36`} />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={invEmpty}>
                      No requests in this filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/80">
                      <td className={`${invTd} font-medium`}>
                        {req.inventory_item_name}
                        {req.notes ? (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="ml-1 cursor-help text-[11px] text-slate-400">
                                  note
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs">{req.notes}</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : null}
                      </td>
                      <td className={invTdNum}>{req.requested_qty}</td>
                      <td className={invTd}>
                        <StatusPill label={req.urgency} tone={urgencyTone(req.urgency)} />
                      </td>
                      <td className={invTd}>
                        <StatusPill label={req.status} tone={statusTone(req.status)} />
                      </td>
                      <td className={`${invTd} hidden text-slate-600 md:table-cell`}>
                        {req.raised_by_name}
                      </td>
                      <td className={`${invTd} hidden whitespace-nowrap text-slate-500 sm:table-cell`}>
                        {format(new Date(req.created_at), 'dd MMM yy')}
                      </td>
                      <td className={`${invTd} text-right`}>
                        {req.status === 'pending' ? (
                          <div className="inline-flex gap-1">
                            <Button
                              size="sm"
                              className="h-7 bg-emerald-600 px-2 text-xs hover:bg-emerald-700"
                              onClick={() => void handleStatus(req.id, 'approved')}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2 text-xs"
                              onClick={() => void handleStatus(req.id, 'rejected')}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PurchaseRequestModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        restaurantId={restaurantId}
        branchId={branchId}
        items={items}
        preselectedItemId={preselectedItem}
        onSaved={() => void load()}
      />
    </>
  );
};

export default PurchasingRequestsPanel;
