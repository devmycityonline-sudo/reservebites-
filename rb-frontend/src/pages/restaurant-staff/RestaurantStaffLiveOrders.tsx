import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  type StaffKdsColumnKey,
  type StaffKdsTableFilter,
  type StaffKdsViewMode,
} from "@/components/kds-staff/staffKdsUtils";
import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { cn } from "@/lib/utils";
import { kdsApi } from "@/services/kdsApi";
import { takeawayApi } from "@/services/takeawayApi";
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
  const panel = useStaffPanelProps("Live Orders / KDS");
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<StaffKdsViewMode>(readStaffKdsViewMode);
  const [tableFilter, setTableFilter] = useState<StaffKdsTableFilter>("all");
  const [openOrder, setOpenOrder] = useState<TakeawayOrder | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [soundOn, setSoundOn] = useState(true);
  const seenOrderIdsRef = useRef<Set<number>>(new Set());
  const initialLoadRef = useRef(true);
  const lastPollRef = useRef<string | null>(null);

  const queueQueryKey = ["kds-queue", restaurantId, branchId] as const;

  const takeawaySettingsQuery = useQuery({
    queryKey: ["takeaway-settings", restaurantId, branchId],
    queryFn: () => takeawayApi.getSettings(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
  });
  const defaultPrepMinutes = takeawaySettingsQuery.data?.avg_prep_time_minutes ?? 20;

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

  const { data: queueOrders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: queueQueryKey,
    queryFn: async () => {
      if (!restaurantId || !branchId) return [];
      const since = lastPollRef.current ?? undefined;
      const rows = await kdsApi.getQueue(restaurantId, branchId, since);
      lastPollRef.current = new Date().toISOString();
      if (since) {
        const previous = queryClient.getQueryData<TakeawayOrder[]>(queueQueryKey) ?? [];
        const map = new Map(previous.map((order) => [order.id, order]));
        rows.forEach((order) => map.set(order.id, order));
        return Array.from(map.values()).filter((order) => columnKeyForStatus(order.status) !== null);
      }
      return rows;
    },
    enabled: isReady && Boolean(restaurantId && branchId),
    staleTime: 0,
    refetchInterval: 5_000,
  });

  const activeOrders = useMemo(() => {
    const term = search.toLowerCase().trim();
    return queueOrders.filter((order) => {
      if (!columnKeyForStatus(order.status)) return false;
      if (!term) return true;
      return (
        order.order_number.toLowerCase().includes(term) ||
        (order.table_number ?? "").toLowerCase().includes(term) ||
        String(order.token_number ?? "").includes(term) ||
        (order.kiosk_name ?? "").toLowerCase().includes(term)
      );
    });
  }, [queueOrders, search]);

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
      toast.success(`${newOrders.length} new dine-in order${newOrders.length > 1 ? "s" : ""}`);
      if (soundOn) playNewOrderChime();
    }
    seenOrderIdsRef.current = currentIds;
  }, [activeOrders, soundOn]);

  const handleAdvance = async (order: TakeawayOrder) => {
    const column = staffKdsColumns.find((c) => c.key === columnKeyForStatus(order.status));
    if (!column?.nextStatus || !restaurantId || !branchId) return;

    const isAccept = column.nextStatus === "accepted";
    const prepMinutes = prepByOrder[order.id] ?? defaultPrepMinutes;
    if (isAccept && (!prepMinutes || prepMinutes < 1)) {
      toast.error("Select a prep time before accepting");
      return;
    }

    setBusyOrderId(order.id);
    try {
      await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: column.nextStatus,
        version: order.version,
        ...(isAccept ? { prep_minutes: prepMinutes } : {}),
      });
      lastPollRef.current = null;
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setBusyOrderId(null);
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
<<<<<<< HEAD
        {!isReady ? (
          <StaffBranchBlockingView context={ctx} />
        ) : (
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Kitchen Display
=======
        <div className="flex h-[calc(100vh-4.25rem)] min-h-0 flex-col gap-2">
          <section className="shrink-0 rounded-xl border border-orange-100/70 bg-white px-3 py-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-0 shrink-0 items-center gap-2">
                <p className="hidden items-center gap-1.5 rounded-full border border-orange-100 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-600 sm:inline-flex">
                  <Sparkles className="h-3 w-3" /> KDS
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
                </p>
                <h1 className="truncate text-lg font-semibold text-slate-900 sm:text-xl">
                  Live Orders / KDS
                </h1>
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
                {isFetching ? <Loader2 className="h-4 w-4 animate-spin text-orange-500" /> : null}
              </div>
            </div>
          </section>

          <div className="min-h-0 flex-1">
          {isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : viewMode === "kanban" ? (
            <StaffKdsKanbanView
              ordersByColumn={ordersByColumn}
              busyOrderId={busyOrderId}
              defaultPrepMinutes={defaultPrepMinutes}
              prepByOrder={prepByOrder}
              onPrepChange={(orderId, minutes) =>
                setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }))
              }
              onAdvance={(order) => void handleAdvance(order)}
              onSelectOrder={setOpenOrder}
            />
          ) : (
            <StaffKdsTableView
              orders={activeOrders}
              statusFilter={tableFilter}
              onStatusFilterChange={setTableFilter}
              busyOrderId={busyOrderId}
              defaultPrepMinutes={defaultPrepMinutes}
              prepByOrder={prepByOrder}
              onPrepChange={(orderId, minutes) =>
                setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }))
              }
              onAdvance={(order) => void handleAdvance(order)}
              onSelectOrder={setOpenOrder}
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
