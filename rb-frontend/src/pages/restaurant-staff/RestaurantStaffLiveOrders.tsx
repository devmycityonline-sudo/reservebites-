import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";

import {

  BellRing,

  Clock,

  Loader2,

  Maximize2,

  Minimize2,

  Printer,

  Search,

  Sparkles,

} from "lucide-react";

import { toast } from "sonner";



import { getEstimatedReadyLabel } from "@/components/live-orders/liveOrderKdsUtils";

import StaffKdsAggregateStrip from "@/components/kds-staff/StaffKdsAggregateStrip";

import StaffKdsTableView from "@/components/kds-staff/StaffKdsTableView";

import StaffKdsTicketRail from "@/components/kds-staff/StaffKdsTicketRail";

import StaffKdsUnavailableStrip from "@/components/kds-staff/StaffKdsUnavailableStrip";

import {

  columnKeyForStatus,

  readStaffKdsViewMode,

  STAFF_KDS_VIEW_STORAGE_KEY,

  nextKitchenStatus,

  filterActiveKdsOrders,

  mergeKdsQueueOrders,

  stabilizeKdsQueue,

  KDS_CHANNEL_FILTERS,

  kdsNextStatusForOrder,

  kdsRequiresPrepMinutes,

  matchesKdsChannelFilter,

  type StaffKdsTableFilter,

  type StaffKdsViewMode,

  type KdsChannelFilter,

  type ClubbedKdsDish,

} from "@/components/kds-staff/staffKdsUtils";

import { resolveAcceptPrepMinutes, type OrderAcceptPrepState } from "@/components/orders/OrderAcceptPrepSelector";

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";

import { useBranchKdsLiveUpdates } from "@/hooks/useBranchKdsLiveUpdates";

import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useBranchOrderLiveUpdates } from "@/hooks/useBranchOrderLiveUpdates";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import type { KdsAggregateTile, KdsMenuItemAvailability } from "@/lib/branchKdsWebSocket";
import { invalidateBranchMenuQueries, MENU_AVAILABILITY_WS_EVENTS } from "@/lib/menuAvailabilitySync";
import { invalidateLiveOrderCaches } from "@/lib/liveOrderCache";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";

import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { kdsApi } from "@/services/kdsApi";

import type { KdsQueueOrder } from "@/types/order";

import { printOrderReceipt } from "@/utils/printReceipt";



const STAFF_KDS_EXPO_STORAGE_KEY = "kds-staff-expo";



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



const playAmendChime = () => {

  try {

    const ctx = new AudioContext();

    const oscillator = ctx.createOscillator();

    const gain = ctx.createGain();

    oscillator.connect(gain);

    gain.connect(ctx.destination);

    oscillator.frequency.value = 440;

    gain.gain.value = 0.035;

    oscillator.start();

    oscillator.stop(ctx.currentTime + 0.28);

  } catch {

    // ignore

  }

};



const readExpoMode = (): boolean => {

  try {

    return localStorage.getItem(STAFF_KDS_EXPO_STORAGE_KEY) === "1";

  } catch {

    return false;

  }

};



type StaffKdsWorkspaceProps = {

  search: string;

  onSearchChange: (value: string) => void;

  channelFilter: KdsChannelFilter;

  onChannelFilterChange: (filter: KdsChannelFilter) => void;

  viewMode: StaffKdsViewMode;

  onViewModeChange: (mode: StaffKdsViewMode) => void;

  soundOn: boolean;

  onSoundToggle: () => void;

  expoMode: boolean;

  onExpoToggle: () => void;

  aggregateTiles: KdsAggregateTile[];

  busyBatchId: number | null;

  onStartBatchPrep: (batchId: number) => void;

  onMarkBatchReady: (batchId: number) => void;

  unavailableItems: KdsMenuItemAvailability[];

  busyMenuItemId: number | null;

  onRestockMenuItem: (menuItemId: number) => void;

  showInitialLoader: boolean;

  activeOrders: KdsQueueOrder[];

  tableFilter: StaffKdsTableFilter;

  onTableFilterChange: (filter: StaffKdsTableFilter) => void;

  busyOrderId: number | null;

  busyItemKey: string | null;

  prepState: OrderAcceptPrepState;

  onSelectPrepPreset: (orderId: number, minutes: number) => void;

  onSelectPrepCustom: (orderId: number) => void;

  onPrepCustomChange: (orderId: number, value: string) => void;

  onAccept: (order: KdsQueueOrder) => void;

  onBump: (order: KdsQueueOrder) => void;

  onEightySix: (menuItemId: number, menuItemName: string) => void;

  onItemStatusAdvance: (dish: ClubbedKdsDish, tableNumber: string) => void;

  openOrder: KdsQueueOrder | null;

  onOpenOrderChange: (order: KdsQueueOrder | null) => void;

  onPrint: (order: KdsQueueOrder) => void;

};



const StaffKdsWorkspace = ({

  search,

  onSearchChange,

  channelFilter,

  onChannelFilterChange,

  viewMode,

  onViewModeChange,

  soundOn,

  onSoundToggle,

  expoMode,

  onExpoToggle,

  aggregateTiles,

  busyBatchId,

  onStartBatchPrep,

  onMarkBatchReady,

  unavailableItems,

  busyMenuItemId,

  onRestockMenuItem,

  showInitialLoader,

  activeOrders,

  tableFilter,

  onTableFilterChange,

  busyOrderId,

  busyItemKey,

  prepState,

  onSelectPrepPreset,

  onSelectPrepCustom,

  onPrepCustomChange,

  onAccept,

  onBump,

  onEightySix,

  onItemStatusAdvance,

  openOrder,

  onOpenOrderChange,

  onPrint,

}: StaffKdsWorkspaceProps) => (
  <div
    className={cn(
      "flex min-h-0 flex-col gap-2",
      expoMode ? "fixed inset-0 z-50 h-screen bg-slate-50 p-2" : "h-[calc(100vh-4.25rem)]",
    )}
  >
    <section className="shrink-0 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <p className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 lg:inline-flex">
            <Sparkles className="h-3 w-3" /> Live
          </p>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-semibold text-slate-900">{activeOrders.length}</span> active
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {KDS_CHANNEL_FILTERS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => onChannelFilterChange(chip.key)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                channelFilter === chip.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-0 flex-1 basis-[140px] sm:max-w-[260px]">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search dish, table, token, order #…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-8 rounded-lg border-slate-200 bg-white pl-8 text-xs"
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(["rail", "table"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onViewModeChange(mode)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  viewMode === mode
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                {mode === "rail" ? "Board" : "Table"}
              </button>
            ))}
          </div>

          <Button

            variant="outline"

            size="sm"

            className="h-8 rounded-lg px-2.5 text-xs"

            onClick={onExpoToggle}

            title={expoMode ? "Exit fullscreen" : "Fullscreen kitchen display"}

          >

            {expoMode ? (

              <Minimize2 className="h-3.5 w-3.5 sm:mr-1" />

            ) : (

              <Maximize2 className="h-3.5 w-3.5 sm:mr-1" />

            )}

            <span className="hidden sm:inline">{expoMode ? "Exit" : "Expo"}</span>

          </Button>

          <Button

            variant="outline"

            size="sm"

            className="h-8 rounded-lg px-2.5 text-xs"

            onClick={onSoundToggle}

          >

            <BellRing className="h-3.5 w-3.5 sm:mr-1" />

            <span className="hidden sm:inline">Sound {soundOn ? "On" : "Off"}</span>

          </Button>

        </div>

      </div>

    </section>



    <StaffKdsAggregateStrip

      tiles={aggregateTiles}

      busyBatchId={busyBatchId}

      onStartPrep={(batchId) => void onStartBatchPrep(batchId)}

      onMarkReady={(batchId) => void onMarkBatchReady(batchId)}

    />



    <StaffKdsUnavailableStrip

      items={unavailableItems}

      busyMenuItemId={busyMenuItemId}

      onRestock={onRestockMenuItem}

    />



    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {showInitialLoader ? (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      ) : viewMode === "rail" ? (
        <StaffKdsTicketRail

          orders={activeOrders}

          busyOrderId={busyOrderId}

          busyMenuItemId={busyMenuItemId}

          prepState={prepState}

          onSelectPrepPreset={onSelectPrepPreset}

          onSelectPrepCustom={onSelectPrepCustom}

          onPrepCustomChange={onPrepCustomChange}

          onAccept={onAccept}

          onBump={onBump}

          onEightySix={onEightySix}

          onSelectOrder={onOpenOrderChange}

        />

      ) : (

        <StaffKdsTableView

          orders={activeOrders}

          statusFilter={tableFilter}

          onStatusFilterChange={onTableFilterChange}

          busyItemKey={busyItemKey}

          onItemStatusAdvance={onItemStatusAdvance}

          onSelectOrder={onOpenOrderChange}

          search={search}

        />

      )}

    </div>



    <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && onOpenOrderChange(null)}>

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

                    <span>{formatMoneyAmount(item.item_total)}</span>

                  </li>

                ))}

              </ul>

              {getEstimatedReadyLabel(openOrder) ? (

                <p className="flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 font-medium text-[#f05a28]">

                  <Clock className="h-4 w-4" />

                  {getEstimatedReadyLabel(openOrder)}

                </p>

              ) : null}

              <Button className="w-full rounded-xl" onClick={() => onPrint(openOrder)}>

                <Printer className="mr-2 h-4 w-4" /> Print ticket

              </Button>

            </div>

          </>

        ) : null}

      </SheetContent>

    </Sheet>

  </div>

);



const RestaurantStaffLiveOrders = () => {

  const panel = useStaffPanelProps("Kitchen KDS");

  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();

  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");

  useRegisterPanelPageSearch({
    placeholder: "Search dish, table, token, order #…",
    value: search,
    onChange: setSearch,
  });

  const [channelFilter, setChannelFilter] = useState<KdsChannelFilter>("all");

  const [viewMode, setViewMode] = useState<StaffKdsViewMode>(readStaffKdsViewMode);

  const [expoMode, setExpoMode] = useState(readExpoMode);

  const [tableFilter, setTableFilter] = useState<StaffKdsTableFilter>("all");

  const [openOrder, setOpenOrder] = useState<KdsQueueOrder | null>(null);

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

  const [aggregateTiles, setAggregateTiles] = useState<KdsAggregateTile[]>([]);

  const [busyBatchId, setBusyBatchId] = useState<number | null>(null);

  const [busyMenuItemId, setBusyMenuItemId] = useState<number | null>(null);

  const [unavailableItems, setUnavailableItems] = useState<KdsMenuItemAvailability[]>([]);

  const seenOrderIdsRef = useRef<Set<number>>(new Set());

  const seenOrderItemCountsRef = useRef<Map<number, number>>(new Map());

  const amendNotifyCooldownRef = useRef<Map<number, number>>(new Map());

  const initialLoadRef = useRef(true);

  const lastPollRef = useRef<string | null>(null);



  const queueQueryKey = ["kds-queue", restaurantId, branchId] as const;

  const aggregateQueryKey = ["kds-aggregate", restaurantId, branchId] as const;

  const unavailableQueryKey = ["kds-unavailable-menu", branchId] as const;

  const pollingFallbackRef = useRef(true);

  const invalidateQueue = useCallback(() => {
    invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
  }, [queryClient, restaurantId, branchId]);

  useBranchOrderLiveUpdates({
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



  useEffect(() => {

    try {

      localStorage.setItem(STAFF_KDS_EXPO_STORAGE_KEY, expoMode ? "1" : "0");

    } catch {

      // ignore

    }

  }, [expoMode]);



  const refreshKdsData = useCallback(async () => {

    lastPollRef.current = null;

    invalidateLiveOrderCaches(queryClient, restaurantId, branchId);

    await Promise.all([

      queryClient.invalidateQueries({ queryKey: queueQueryKey }),

      queryClient.invalidateQueries({ queryKey: aggregateQueryKey }),

      queryClient.invalidateQueries({ queryKey: unavailableQueryKey }),

    ]);

  }, [queryClient, restaurantId, branchId, queueQueryKey, aggregateQueryKey, unavailableQueryKey]);



  const { usePollingFallback, pollIntervalMs } = useBranchKdsLiveUpdates({

    restaurantId,

    branchId,

    enabled: isReady && Boolean(restaurantId && branchId),

    pollIntervalMs: OWNER_POLL.LIVE_ORDERS_MS,

    onUpdate: (payload) => {

      if (payload.event === "order_amended" && payload.order_id) {

        const amendLabel = payload.amend_number ? `Amend #${payload.amend_number}` : "Order amended";

        toast.message(`${amendLabel} — new kitchen items`, {

          description: `Order #${payload.order_id} updated`,

        });

        if (soundOn) playAmendChime();

        amendNotifyCooldownRef.current.set(payload.order_id, Date.now());

      }

      if (payload.aggregates) {

        setAggregateTiles(payload.aggregates);

      }

      if (MENU_AVAILABILITY_WS_EVENTS.has(payload.event)) {

        invalidateBranchMenuQueries(queryClient, branchId);

        if (payload.menu_item) {

          setUnavailableItems((prev) => {

            if (payload.menu_item!.is_available) {

              return prev.filter((row) => row.id !== payload.menu_item!.id);

            }

            const exists = prev.some((row) => row.id === payload.menu_item!.id);

            if (exists) return prev;

            return [...prev, payload.menu_item!].sort((a, b) => a.name.localeCompare(b.name));

          });

        } else {

          void queryClient.invalidateQueries({ queryKey: unavailableQueryKey });

        }

      }

      void refreshKdsData();

    },

  });



  pollingFallbackRef.current = usePollingFallback;



  const { data: queueOrders = [], isLoading } = useQuery({

    queryKey: queueQueryKey,

    queryFn: async () => {

      if (!restaurantId || !branchId) return [];

      const since = pollingFallbackRef.current ? lastPollRef.current ?? undefined : undefined;

      const rows = await kdsApi.getQueue(restaurantId, branchId, since);

      if (pollingFallbackRef.current) {

        lastPollRef.current = new Date().toISOString();

      }



      const previous = queryClient.getQueryData<KdsQueueOrder[]>(queueQueryKey);

      const merged = since

        ? mergeKdsQueueOrders(previous ?? [], rows)

        : filterActiveKdsOrders(rows);



      return stabilizeKdsQueue(previous, merged);

    },

    enabled: isReady && Boolean(restaurantId && branchId),

    placeholderData: keepPreviousData,

    staleTime: 10_000,
    refetchInterval: pollIntervalMs,

    refetchIntervalInBackground: usePollingFallback,
    refetchOnWindowFocus: false,

  });



  useQuery({

    queryKey: aggregateQueryKey,

    queryFn: async () => {

      if (!restaurantId || !branchId) return [];

      const tiles = await kdsApi.getAggregate(restaurantId, branchId);

      setAggregateTiles(tiles);

      return tiles;

    },

    enabled: isReady && Boolean(restaurantId && branchId),

    staleTime: 10_000,

    refetchInterval: pollIntervalMs,

    refetchIntervalInBackground: usePollingFallback,

    refetchOnWindowFocus: false,

  });



  useQuery({

    queryKey: unavailableQueryKey,

    queryFn: async () => {

      if (!restaurantId || !branchId) return [];

      const rows = await kdsApi.getUnavailableMenuItems(restaurantId, branchId);

      setUnavailableItems(rows);

      return rows;

    },

    enabled: isReady && Boolean(restaurantId && branchId),

    staleTime: 10_000,

    refetchInterval: pollIntervalMs,

    refetchIntervalInBackground: usePollingFallback,

    refetchOnWindowFocus: false,

  });



  const showInitialLoader = isLoading && queueOrders.length === 0;



  const activeOrders = useMemo(() => {

    const term = search.toLowerCase().trim();

    return queueOrders.filter((order) => {

      if (!columnKeyForStatus(order.status)) return false;

      if (!matchesKdsChannelFilter(order, channelFilter)) return false;

      if (!term) return true;

      const itemHit = order.items.some(
        (item) =>
          item.menu_item_name.toLowerCase().includes(term) ||
          (item.variant_name ?? "").toLowerCase().includes(term),
      );

      return (

        order.order_number.toLowerCase().includes(term) ||

        (order.table_number ?? "").toLowerCase().includes(term) ||

        String(order.token_number ?? "").includes(term) ||

        (order.kiosk_name ?? "").toLowerCase().includes(term) ||

        order.service_type.toLowerCase().includes(term) ||

        itemHit

      );

    });

  }, [queueOrders, search, channelFilter]);



  useEffect(() => {

    if (!activeOrders.length) return;

    const countActiveItems = (order: KdsQueueOrder) =>

      order.items.filter((item) => item.item_status !== "cancelled").length;

    const currentIds = new Set(activeOrders.map((o) => o.id));

    if (initialLoadRef.current) {

      seenOrderIdsRef.current = currentIds;

      seenOrderItemCountsRef.current = new Map(

        activeOrders.map((o) => [o.id, countActiveItems(o)]),

      );

      initialLoadRef.current = false;

      return;

    }

    const newOrders = activeOrders.filter((o) => !seenOrderIdsRef.current.has(o.id));

    if (newOrders.length > 0) {

      toast.success(`${newOrders.length} new kitchen order${newOrders.length > 1 ? "s" : ""}`);

      if (soundOn) playNewOrderChime();

    }

    const now = Date.now();

    const amendedOrders = activeOrders.filter((order) => {

      if (!seenOrderIdsRef.current.has(order.id)) return false;

      if (now - (amendNotifyCooldownRef.current.get(order.id) ?? 0) < 5000) return false;

      const previousCount = seenOrderItemCountsRef.current.get(order.id) ?? 0;

      return countActiveItems(order) > previousCount;

    });

    if (amendedOrders.length > 0) {

      toast.message(

        `${amendedOrders.length} order amend${amendedOrders.length > 1 ? "s" : ""} — new kitchen items`,

      );

      if (soundOn) playAmendChime();

    }

    seenOrderIdsRef.current = currentIds;

    seenOrderItemCountsRef.current = new Map(

      activeOrders.map((o) => [o.id, countActiveItems(o)]),

    );

  }, [activeOrders, soundOn]);



  const handleAccept = async (order: KdsQueueOrder) => {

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

      await refreshKdsData();

      toast.success("Order accepted");

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to update order");

    } finally {

      setBusyOrderId(null);

    }

  };



  const handleBump = async (order: KdsQueueOrder) => {

    if (!restaurantId || !branchId) return;

    setBusyOrderId(order.id);

    try {

      await kdsApi.bumpOrder(restaurantId, branchId, order.id, { version: order.version });

      lastPollRef.current = null;

      await refreshKdsData();

      toast.success("Ticket bumped to ready");

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to bump ticket");

    } finally {

      setBusyOrderId(null);

    }

  };



  const handleStartBatchPrep = async (batchId: number) => {

    if (!restaurantId || !branchId) return;

    setBusyBatchId(batchId);

    try {

      const tiles = await kdsApi.startBatchPrep(restaurantId, branchId, batchId);

      setAggregateTiles(tiles);

      await refreshKdsData();

      toast.success("Batch prep started");

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to start batch prep");

    } finally {

      setBusyBatchId(null);

    }

  };



  const handleMarkBatchReady = async (batchId: number) => {

    if (!restaurantId || !branchId) return;

    setBusyBatchId(batchId);

    try {

      const tiles = await kdsApi.markBatchReady(restaurantId, branchId, batchId);

      setAggregateTiles(tiles);

      await refreshKdsData();

      toast.success("Batch marked ready");

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to mark batch ready");

    } finally {

      setBusyBatchId(null);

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

      await refreshKdsData();

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to update dish status");

    } finally {

      setBusyItemKey(null);

    }

  };



  const handleEightySix = async (menuItemId: number, menuItemName: string) => {

    if (!restaurantId || !branchId) return;

    setBusyMenuItemId(menuItemId);

    try {

      const updated = await kdsApi.eightySixMenuItem(restaurantId, branchId, menuItemId);

      setUnavailableItems((prev) => {

        const exists = prev.some((row) => row.id === updated.id);

        if (exists) return prev;

        return [...prev, updated].sort((a, b) => a.name.localeCompare(b.name));

      });

      invalidateBranchMenuQueries(queryClient, branchId);

      toast.success(`${menuItemName} marked out of stock (86)`);

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to 86 item");

    } finally {

      setBusyMenuItemId(null);

    }

  };



  const handleRestockMenuItem = async (menuItemId: number) => {

    if (!restaurantId || !branchId) return;

    setBusyMenuItemId(menuItemId);

    try {

      await kdsApi.restockMenuItem(restaurantId, branchId, menuItemId);

      setUnavailableItems((prev) => prev.filter((row) => row.id !== menuItemId));

      invalidateBranchMenuQueries(queryClient, branchId);

      toast.success("Item restocked");

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Failed to restock item");

    } finally {

      setBusyMenuItemId(null);

    }

  };



  const handlePrint = useCallback((order: KdsQueueOrder) => {

    printOrderReceipt(order, {

      tokenNumber: order.token_number,

      tableNumber: order.table_number,

      subtitle: order.kiosk_name ? `Kiosk: ${order.kiosk_name}` : "Kiosk Dine-in",

    });

  }, []);



  const workspaceProps = {

    search,

    onSearchChange: setSearch,

    channelFilter,

    onChannelFilterChange: setChannelFilter,

    viewMode,

    onViewModeChange: setViewMode,

    soundOn,

    onSoundToggle: () => setSoundOn((v) => !v),

    expoMode,

    onExpoToggle: () => setExpoMode((v) => !v),

    aggregateTiles,

    busyBatchId,

    onStartBatchPrep: handleStartBatchPrep,

    onMarkBatchReady: handleMarkBatchReady,

    unavailableItems,

    busyMenuItemId,

    onRestockMenuItem: (menuItemId: number) => void handleRestockMenuItem(menuItemId),

    showInitialLoader,

    activeOrders,

    tableFilter,

    onTableFilterChange: setTableFilter,

    busyOrderId,

    busyItemKey,

    prepState,

    onSelectPrepPreset: (orderId: number, minutes: number) => {

      setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }));

      setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: false }));

    },

    onSelectPrepCustom: (orderId: number) => {

      setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: true }));

    },

    onPrepCustomChange: (orderId: number, value: string) => {

      setCustomPrepByOrder((prev) => ({ ...prev, [orderId]: value }));

    },

    onAccept: (order: KdsQueueOrder) => void handleAccept(order),

    onBump: (order: KdsQueueOrder) => void handleBump(order),

    onEightySix: (menuItemId: number, menuItemName: string) => void handleEightySix(menuItemId, menuItemName),

    onItemStatusAdvance: handleItemStatusAdvance,

    openOrder,

    onOpenOrderChange: setOpenOrder,

    onPrint: handlePrint,

  };



  if (!isReady) {

    return (

      <RestaurantPanelLayout {...panel}>

        <AppPageTransition>

          <StaffBranchBlockingView context={ctx} />

        </AppPageTransition>

      </RestaurantPanelLayout>

    );

  }



  if (expoMode) {

    return <StaffKdsWorkspace {...workspaceProps} />;

  }



  return (

    <RestaurantPanelLayout {...panel}>

      <AppPageTransition>

        <StaffKdsWorkspace {...workspaceProps} />

      </AppPageTransition>

    </RestaurantPanelLayout>

  );

};



export default RestaurantStaffLiveOrders;

