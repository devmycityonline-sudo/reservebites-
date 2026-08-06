import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Car, Loader2, Phone, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';

import {
  canMarkDriveThroughCollected,
  canMarkDriveThroughReady,
  driveThroughStatusLabel,
  formatItemsSummary,
  formatVehicleDescription,
  formatVehicleTypeLabel,
  sortDriveThroughQueue,
} from '@/lib/driveThroughQueue';
import { invalidateLiveOrderCaches } from '@/lib/liveOrderCache';
import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import { posApi } from '@/services/posApi';
import type { TakeawayOrder } from '@/types/order';

type PosDriveThroughQueueProps = {
  restaurantId: number;
  branchId: number;
  onNewOrder: () => void;
};

const COLLECTED_FADE_MS = 2 * 60 * 1000;

function statusBadgeClass(status: string): string {
  if (status === 'Ready' || status === 'Collected') return 'bg-emerald-100 text-emerald-800';
  if (status === 'Preparing') return 'bg-amber-100 text-amber-800';
  return 'bg-slate-100 text-slate-700';
}

type OrderCardProps = {
  order: TakeawayOrder;
  faded?: boolean;
  actingId: number | null;
  onMarkReady: (order: TakeawayOrder) => void;
  onMarkCollected: (order: TakeawayOrder) => void;
};

const DriveThroughOrderCard = ({
  order,
  faded,
  actingId,
  onMarkReady,
  onMarkCollected,
}: OrderCardProps) => {
  const statusLabel = driveThroughStatusLabel(order);
  const phone = order.customer_phone?.trim();
  const vehicleNumber = order.customer_vehicle_number?.trim() || '—';

  return (
    <article
      className={cn(
        'rounded-2xl border bg-white p-4 shadow-sm transition-opacity',
        faded ? 'border-slate-100 opacity-50' : 'border-orange-100',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-900">#{order.order_number}</span>
            {order.token_number ? (
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-[#FF5722]">
                Token {order.token_number}
              </span>
            ) : null}
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                statusBadgeClass(statusLabel),
              )}
            >
              {statusLabel}
            </span>
          </div>

          <p className="mt-2 text-xl font-black tracking-wide text-[#FF5722]">{vehicleNumber}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {order.customer_vehicle_type?.trim() ? (
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-800">
                {formatVehicleTypeLabel(order.customer_vehicle_type)}
              </span>
            ) : null}
            <p className="text-sm text-slate-600">{formatVehicleDescription(order)}</p>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span>{order.customer_name || 'Walk-in'}</span>
            {phone ? (
              <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-[#FF5722] hover:underline">
                <Phone className="h-3 w-3" />
                {phone}
              </a>
            ) : null}
          </div>

          <p className="mt-2 text-xs text-slate-500">{formatItemsSummary(order)}</p>
        </div>

        <div className="text-right">
          <p className="text-base font-bold text-slate-900">
            ₹{Number(order.total_amount).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
          </p>
          {order.payment_status === 'paid' ? (
            <p className="mt-1 text-[10px] font-semibold text-emerald-600">Pre-paid online</p>
          ) : null}
        </div>
      </div>

      {!faded ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {canMarkDriveThroughReady(order) ? (
            <button
              type="button"
              disabled={actingId === order.id}
              onClick={() => onMarkReady(order)}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
            >
              Mark Ready
            </button>
          ) : null}
          {canMarkDriveThroughCollected(order) ? (
            <button
              type="button"
              disabled={actingId === order.id}
              onClick={() => onMarkCollected(order)}
              className={cn('rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60', posPrimaryBtn)}
            >
              Mark Collected
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
};

const PosDriveThroughQueue = ({ restaurantId, branchId, onNewOrder }: PosDriveThroughQueueProps) => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [actingId, setActingId] = useState<number | null>(null);
  const [recentlyCollected, setRecentlyCollected] = useState<{ order: TakeawayOrder; at: number }[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - COLLECTED_FADE_MS;
      setRecentlyCollected((prev) => prev.filter((entry) => entry.at > cutoff));
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const queueQuery = useQuery({
    queryKey: ['pos-drive-through-queue', restaurantId, branchId],
    queryFn: () => posApi.getDriveThroughQueue(restaurantId, branchId),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: 15_000,
  });

  const searchQueryEnabled = debouncedQuery.length >= 2;
  const searchResultsQuery = useQuery({
    queryKey: ['pos-drive-through-search', restaurantId, branchId, debouncedQuery],
    queryFn: () => posApi.searchDriveThroughOrders(restaurantId, branchId, debouncedQuery),
    enabled: Boolean(restaurantId && branchId) && searchQueryEnabled,
  });

  const statusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: number; status: 'ready' | 'collected' }) =>
      posApi.updateOrderStatus(orderId, status),
    onSuccess: (order, vars) => {
      if (vars.status === 'collected') {
        setRecentlyCollected((prev) => [{ order, at: Date.now() }, ...prev].slice(0, 10));
      }
      toast.success(vars.status === 'collected' ? 'Order collected' : 'Order marked ready');
      void queryClient.invalidateQueries({ queryKey: ['pos-drive-through-queue', restaurantId, branchId] });
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
      if (searchQueryEnabled) {
        void queryClient.invalidateQueries({
          queryKey: ['pos-drive-through-search', restaurantId, branchId, debouncedQuery],
        });
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    },
  });

  const activeQueue = useMemo(() => {
    const collectedIds = new Set(recentlyCollected.map((entry) => entry.order.id));
    return sortDriveThroughQueue((queueQuery.data ?? []).filter((order) => !collectedIds.has(order.id)));
  }, [queueQuery.data, recentlyCollected]);

  const searchResults = searchResultsQuery.data ?? [];
  const isSearching = searchQueryEnabled;
  const isLoading =
    (queueQuery.isLoading && !queueQuery.data) ||
    (isSearching && searchResultsQuery.isLoading && !searchResultsQuery.data);

  const runStatus = async (order: TakeawayOrder, status: 'ready' | 'collected') => {
    setActingId(order.id);
    try {
      await statusMutation.mutateAsync({ orderId: order.id, status });
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-gradient-to-b from-white to-orange-50/30">
      <div className="shrink-0 border-b border-orange-100 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Drive-Through Queue</h2>
            <p className="text-xs text-slate-500">Live lane orders · refreshes every 15s</p>
          </div>
          <button
            type="button"
            onClick={onNewOrder}
            className={cn('inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white', posPrimaryBtn)}
          >
            <Plus className="h-4 w-4" />
            New Order
          </button>
        </div>

        <div className="relative mt-3 max-w-lg">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vehicle no., order no., or phone…"
            className="h-10 w-full rounded-xl border border-orange-100 pl-9 pr-3 text-sm outline-none focus:border-[#FF5722] focus:ring-2 focus:ring-[#FF5722]/15"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#FF5722]" />
          </div>
        ) : isSearching ? (
          searchResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <Search className="h-10 w-10 text-slate-300" />
              <p className="text-sm text-slate-500">No orders match &ldquo;{debouncedQuery}&rdquo;</p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Search results</p>
              {searchResults.map((order) => (
                <DriveThroughOrderCard
                  key={order.id}
                  order={order}
                  actingId={actingId}
                  onMarkReady={(o) => void runStatus(o, 'ready')}
                  onMarkCollected={(o) => void runStatus(o, 'collected')}
                />
              ))}
            </div>
          )
        ) : activeQueue.length === 0 && recentlyCollected.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5722]">
              <Car className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">No active drive-through orders</p>
              <p className="mt-1 text-xs text-slate-500">
                New lane orders appear here automatically. Use search to pull up pre-paid online orders.
              </p>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-3">
            {activeQueue.map((order) => (
              <DriveThroughOrderCard
                key={order.id}
                order={order}
                actingId={actingId}
                onMarkReady={(o) => void runStatus(o, 'ready')}
                onMarkCollected={(o) => void runStatus(o, 'collected')}
              />
            ))}

            {recentlyCollected.length > 0 ? (
              <div className="mt-6 space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Recently collected</p>
                {recentlyCollected.map(({ order }) => (
                  <DriveThroughOrderCard
                    key={`collected-${order.id}`}
                    order={order}
                    faded
                    actingId={actingId}
                    onMarkReady={() => undefined}
                    onMarkCollected={() => undefined}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

export default PosDriveThroughQueue;
