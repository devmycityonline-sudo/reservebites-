import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BellRing,
  Clock,
  Loader2,
  Printer,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { getEstimatedReadyLabel } from "@/components/live-orders/liveOrderKdsUtils";
import StaffKdsKanbanView from "@/components/kds-staff/StaffKdsKanbanView";
import StaffKdsTableView from "@/components/kds-staff/StaffKdsTableView";
import {
  columnKeyForStatus,
  readStaffKdsViewMode,
  STAFF_KDS_VIEW_STORAGE_KEY,
  staffKdsColumns,
  nextKitchenStatus,
  filterActiveKdsOrders,
  mergeKdsQueueOrders,
  stabilizeKdsQueue,
  KDS_CHANNEL_FILTERS,
  kdsNextStatusForOrder,
  kdsRequiresPrepMinutes,
  matchesKdsChannelFilter,
  type StaffKdsColumnKey,
  type ClubbedKdsDish,
  type StaffKdsTableFilter,
  type StaffKdsViewMode,
  type KdsChannelFilter,
} from "@/components/kds-staff/staffKdsUtils";
import { resolveAcceptPrepMinutes } from "@/components/orders/OrderAcceptPrepSelector";
import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useBranchOrderLiveUpdates } from "@/hooks/useBranchOrderLiveUpdates";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { cn } from "@/lib/utils";
import { kdsApi } from "@/services/kdsApi";
import type { TakeawayOrder } from "@/types/order";
import { printOrderReceipt } from "@/utils/printReceipt";

const playNewOrderChime = () => {
  try {
    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.frequency.value = 660;
    gain.gain.value = 0.03;
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.18);
  } catch {
    // ignore
  }
};

const RestaurantStaffLiveOrders = () => {
  const panel = useStaffPanelProps("Kitchen KDS");
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<KdsChannelFilter>("all");
  const [viewMode, setViewMode] = useState<StaffKdsViewMode>(readStaffKdsViewMode);
  const [tableFilter, setTableFilter] = useState<StaffKdsTableFilter>("all");
  const [openOrder, setOpenOrder] = useState<TakeawayOrder | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [busyItemKey, setBusyItemKey] = useState<string | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [customPrepByOrder, setCustomPrepByOrder] = useState<Record<number, string>>({});
  const [showCustomPrepByOrder, setShowCustomPrepByOrder] = useState<Record<number, boolean>>({});
  const prepState = useMemo(
    () => ({ prepByOrder, customPrepByOrder, showCustomPrepByOrder }),
    [prepByOrder, customPrepByOrder, showCustomPrepByOrder],
  );
  const [soundOn, setSoundOn] = useState(true);
  const seenOrderIdsRef = useRef<Set<number>>(new Set());
  const initialLoadRef = useRef(true);
  const lastPollRef = useRef<string | null>(null);

  const queueQueryKey = ["kds-queue", restaurantId, branchId] as const;

  const invalidateQueue = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queueQueryKey });
  }, [queryClient, queueQueryKey]);

  const { pollIntervalMs } = useBranchOrderLiveUpdates({
    branchId,
    enabled: isReady && Boolean(restaurantId && branchId),
    pollIntervalMs: 10_000,
    onUpdate: invalidateQueue,
  });

  useEffect(() => {
    lastPollRef.current = null;
  }, [restaurantId, branchId]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_KDS_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const { data: queueOrders = [], isLoading, refetch } = useQuery({
    queryKey: queueQueryKey,
    queryFn: async () => {
      if (!restaurantId || !branchId) return [];
      const since = lastPollRef.current ?? undefined;
      const rows = await kdsApi.getQueue(restaurantId, branchId, since);
      lastPollRef.current = new Date().toISOString();

      const previous = queryClient.getQueryData<TakeawayOrder[]>(queueQueryKey);
      const merged = since
        ? mergeKdsQueueOrders(previous ?? [], rows)
        : filterActiveKdsOrders(rows);

      return stabilizeKdsQueue(previous, merged);
    },
    enabled: isReady && Boolean(restaurantId && branchId),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    refetchInterval: pollIntervalMs,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
  });

  const showInitialLoader = isLoading && queueOrders.length === 0;

  const activeOrders = useMemo(() => {
    const term = search.toLowerCase().trim();
    return queueOrders.filter((order) => {
      if (!columnKeyForStatus(order.status)) return false;
      if (!matchesKdsChannelFilter(order, channelFilter)) return false;
      if (!term) return true;
      return (
        order.order_number.toLowerCase().includes(term) ||
        (order.table_number ?? "").toLowerCase().includes(term) ||
        String(order.token_number ?? "").includes(term) ||
        (order.kiosk_name ?? "").toLowerCase().includes(term) ||
        order.service_type.toLowerCase().includes(term)
      );
    });
  }, [queueOrders, search, channelFilter]);

  const ordersByColumn = useMemo(() => {
    const map = {
      pending: [],
      accepted: [],
      preparing: [],
      ready: [],
    } as Record<StaffKdsColumnKey, TakeawayOrder[]>;

    activeOrders.forEach((order) => {
      const key = columnKeyForStatus(order.status);
      if (key) map[key].push(order);
    });

    return map;
  }, [activeOrders]);

  useEffect(() => {
    if (!activeOrders.length) return;
    const currentIds = new Set(activeOrders.map((o) => o.id));
    if (initialLoadRef.current) {
      seenOrderIdsRef.current = currentIds;
      initialLoadRef.current = false;
      return;
    }
    const newOrders = activeOrders.filter((o) => !seenOrderIdsRef.current.has(o.id));
    if (newOrders.length > 0) {
      toast.success(`${newOrders.length} new kitchen order${newOrders.length > 1 ? "s" : ""}`);
      if (soundOn) playNewOrderChime();
    }
    seenOrderIdsRef.current = currentIds;
  }, [activeOrders, soundOn]);

  const handleAdvance = async (order: TakeawayOrder) => {
    const nextStatus = kdsNextStatusForOrder(order);
    if (!nextStatus || !restaurantId || !branchId) return;

    const needsPrep = kdsRequiresPrepMinutes(order);
    const prepMinutes = needsPrep ? resolveAcceptPrepMinutes(order.id, prepState) : null;
    if (needsPrep && !prepMinutes) {
      toast.error("Select a prep time before accepting");
      return;
    }

    setBusyOrderId(order.id);
    try {
      await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: nextStatus,
        version: order.version,
        ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
      });
      lastPollRef.current = null;
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleItemStatusAdvance = async (dish: ClubbedKdsDish, tableNumber: string) => {
    const nextStatus = nextKitchenStatus(dish.kitchenStatus);
    if (!nextStatus || nextStatus === "pending" || !restaurantId || !branchId) return;

    const itemKey = `${tableNumber}:${dish.key}`;
    setBusyItemKey(itemKey);
    try {
      await kdsApi.updateItemKitchenStatus(restaurantId, branchId, dish.representativeItemId, {
        kitchen_status: nextStatus,
        table_number: tableNumber,
      });
      lastPollRef.current = null;
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update dish status");
    } finally {
      setBusyItemKey(null);
    }
  };

  const handlePrint = useCallback((order: TakeawayOrder) => {
    printOrderReceipt(order, {
      tokenNumber: order.token_number,
      tableNumber: order.table_number,
      subtitle: order.kiosk_name ? `Kiosk: ${order.kiosk_name}` : "Kiosk Dine-in",
    });
  }, []);

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        {!isReady ? (
          <StaffBranchBlockingView context={ctx} />
        ) : (
        <div className="flex h-[calc(100vh-4.25rem)] min-h-0 flex-col gap-2">
          <section className="shrink-0 rounded-xl border border-orange-100/70 bg-white px-3 py-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-0 shrink-0 items-center gap-2">
                <p className="hidden items-center gap-1.5 rounded-full border border-orange-100 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-600 sm:inline-flex">
                  <Sparkles className="h-3 w-3" /> KDS
                </p>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-semibold text-slate-900 sm:text-xl">
                    Kitchen KDS
                  </h1>
                  <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">
                    All orders needing prep for this branch — dine-in, delivery, and takeaway.
                  </p>
                </div>
              </div>

              <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
                {KDS_CHANNEL_FILTERS.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setChannelFilter(chip.key)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      channelFilter === chip.key
                        ? "bg-[#f05a28] text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:text-slate-900",
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[140px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search token, table, order #..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 rounded-xl pl-9"
                />
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  {(["kanban", "table"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-all sm:px-3 sm:py-1.5",
                        viewMode === mode
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900",
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl px-2.5 sm:px-3"
                  onClick={() => setSoundOn((v) => !v)}
                >
                  <BellRing className="h-4 w-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Sound {soundOn ? "On" : "Off"}</span>
                </Button>
              </div>
            </div>
          </section>

          <div className="min-h-0 flex-1">
          {showInitialLoader ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : viewMode === "kanban" ? (
            <StaffKdsKanbanView
              ordersByColumn={ordersByColumn}
              busyOrderId={busyOrderId}
              prepState={prepState}
              onSelectPrepPreset={(orderId, minutes) => {
                setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }));
                setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: false }));
              }}
              onSelectPrepCustom={(orderId) => {
                setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: true }));
              }}
              onPrepCustomChange={(orderId, value) => {
                setCustomPrepByOrder((prev) => ({ ...prev, [orderId]: value }));
              }}
              onAdvance={(order) => void handleAdvance(order)}
              onSelectOrder={setOpenOrder}
            />
          ) : (
            <StaffKdsTableView
              orders={activeOrders}
              statusFilter={tableFilter}
              onStatusFilterChange={setTableFilter}
              busyItemKey={busyItemKey}
              onItemStatusAdvance={(dish, tableNumber) => void handleItemStatusAdvance(dish, tableNumber)}
            />
          )}
          </div>

          <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && setOpenOrder(null)}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              {openOrder ? (
                <>
                  <SheetHeader>
                    <SheetTitle>{openOrder.order_number}</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4 space-y-3 text-sm">
                    {openOrder.token_number ? (
                      <p>
                        Token: <strong>#{openOrder.token_number}</strong>
                      </p>
                    ) : null}
                    {openOrder.table_number ? (
                      <p>
                        Table: <strong>{openOrder.table_number}</strong>
                      </p>
                    ) : null}
                    <ul className="space-y-2">
                      {openOrder.items.map((item) => (
                        <li key={item.id} className="flex justify-between">
                          <span>
                            {item.quantity}x {item.menu_item_name}
                          </span>
                          <span>{item.item_total}</span>
                        </li>
                      ))}
                    </ul>
                    {getEstimatedReadyLabel(openOrder) ? (
                      <p className="flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 font-medium text-[#f05a28]">
                        <Clock className="h-4 w-4" />
                        {getEstimatedReadyLabel(openOrder)}
                      </p>
                    ) : null}
                    <Button className="w-full rounded-xl" onClick={() => handlePrint(openOrder)}>
                      <Printer className="mr-2 h-4 w-4" /> Print ticket
                    </Button>
                  </div>
                </>
              ) : null}
            </SheetContent>
          </Sheet>
        </div>
        )}
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffLiveOrders;
