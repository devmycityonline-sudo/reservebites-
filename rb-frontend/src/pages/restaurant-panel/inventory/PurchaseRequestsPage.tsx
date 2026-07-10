import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import PurchaseRequestModal from '@/components/inventory/PurchaseRequestModal';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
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
  getItems,
  getPurchaseRequests,
  updatePurchaseRequestStatus,
} from '@/services/inventoryApi';
import type { InventoryItem, PurchaseRequest, PurchaseStatus } from '@/types/inventory';

type FilterTab = 'all' | PurchaseStatus;

const urgencyTone = (u: string) => {
  if (u === 'high') return 'red';
  if (u === 'medium') return 'amber';
  return 'gray';
};

const statusTone = (s: string) => {
  if (s === 'approved') return 'green';
  if (s === 'rejected') return 'red';
  return 'amber';
};

const PurchaseRequestsPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>(
    (searchParams.get('status') as FilterTab) || 'all',
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [preselectedItem, setPreselectedItem] = useState<number | null>(
    searchParams.get('item') ? Number(searchParams.get('item')) : null,
  );

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const [reqs, itemList] = await Promise.all([
        getPurchaseRequests(restaurantId, branchId),
        getItems(restaurantId, branchId, { is_active: true }),
      ]);
      setRequests(reqs);
      setItems(itemList);
    } catch {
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
    <InventoryBranchGate moduleLabel="purchase requests">
      <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Purchase requests</h1>
            <p className="text-sm text-slate-500">Raise and approve restock requests</p>
          </div>
          <Button
            onClick={() => {
              setPreselectedItem(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> New request
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as FilterTab[]).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={filter === tab ? 'default' : 'outline'}
              onClick={() => setFilter(tab)}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-slate-600">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Requested qty</th>
                  <th className="px-4 py-3">Urgency</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Raised by</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No requests in this tab.
                    </td>
                  </tr>
                ) : (
                  filtered.map((req) => (
                    <tr key={req.id} className="border-b border-slate-50">
                      <td className="px-4 py-3 font-medium">{req.inventory_item_name}</td>
                      <td className="px-4 py-3">{req.requested_qty}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={req.urgency} tone={urgencyTone(req.urgency)} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill label={req.status} tone={statusTone(req.status)} />
                      </td>
                      <td className="px-4 py-3">{req.raised_by_name}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {format(new Date(req.created_at), 'dd MMM yyyy')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {req.notes ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button size="sm" variant="ghost">
                                    Notes
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>{req.notes}</TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : null}
                          {req.status === 'pending' ? (
                            <>
                              <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700"
                                onClick={() => void handleStatus(req.id, 'approved')}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => void handleStatus(req.id, 'rejected')}
                              >
                                Reject
                              </Button>
                            </>
                          ) : null}
                        </div>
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
    </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default PurchaseRequestsPage;
