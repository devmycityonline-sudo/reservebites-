import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BellRing,
  CarFront,
  ChefHat,
  ChevronDown,
  Clock,
  Columns3,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Package,
  Search,
  Table2,
  AlertTriangle,
  UserRound,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

import LiveOrdersKanbanView from "@/components/live-orders/LiveOrdersKanbanView";
import LiveOrdersTableView from "@/components/live-orders/LiveOrdersTableView";
import StaffKdsAggregateStrip from "@/components/kds-staff/StaffKdsAggregateStrip";
import StaffKdsTicketRail from "@/components/kds-staff/StaffKdsTicketRail";
import { filterActiveKdsOrders } from "@/components/kds-staff/staffKdsUtils";
import {
  orderMatchesSearch,
  readOwnerLiveViewMode,
  isStaleNewOrder,
  OWNER_LIVE_VIEW_STORAGE_KEY,
  type OwnerLiveViewMode,
  type TableStatusFilter,
} from "@/components/live-orders/liveOrderKdsUtils";

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";
import { getOrderStatusDisplay } from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useBranchOrderLiveUpdates } from "@/hooks/useBranchOrderLiveUpdates";
import { useBranchKdsLiveUpdates } from "@/hooks/useBranchKdsLiveUpdates";
import type { KdsAggregateTile } from "@/lib/branchKdsWebSocket";
import { formatOrderItemsList } from "@/lib/orderItems";
import {
  deliveryNextAction,
  dineInNextAction,
  driveThroughAction,
  orderMatchesTab,
  SERVICE_CHANNELS,
  type OrderTabKey,
  type ServiceChannel,
} from "@/lib/ownerOrderHub";
import {
  getTakeawayCustomerLabel,
  getTakeawayOrderSourceBadge,
  getTakeawayQueueAction,
} from "@/lib/takeawayQueue";
import { formatDriveThroughVehicle } from "@/lib/driveThroughQueue";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { cn } from "@/lib/utils";
import { deliveryOrdersApi } from "@/services/deliveryOrdersApi";
import { driveThroughApi } from "@/services/driveThroughApi";
import { kdsApi } from "@/services/kdsApi";
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

type TabKey = OrderTabKey;

const tabs: { key: TabKey; label: string; icon: typeof Package }[] = [
  { key: "new", label: "New", icon: BellRing },
  { key: "preparing", label: "Preparing", icon: ChefHat },
  { key: "ready", label: "Ready", icon: Package },
  { key: "completed", label: "Completed", icon: Clock },
];

const nextAction = deliveryNextAction;

const channelSubtitle: Record<ServiceChannel, string> = {
  delivery: "Delivery orders for your branch",
  takeaway: "Takeaway pickup queue",
  drive_through: "Drive-through lane queue",
  dine_in: "Kiosk dine-in / kitchen orders",
};

const playChime = () => {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.03;
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // blocked until user gesture
  }
};

const viewModes: { key: OwnerLiveViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { key: "cards", label: "Cards", icon: LayoutGrid },
  { key: "kanban", label: "Board", icon: List },
  { key: "table", label: "Table", icon: Table2 },
  { key: "rail", label: "Kitchen", icon: Columns3 },
];

const OwnerLiveOrders = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [serviceChannel, setServiceChannel] = useState<ServiceChannel>("delivery");
  const [activeTab, setActiveTab] = useState<TabKey>("new");
  const [viewMode, setViewMode] = useState<OwnerLiveViewMode>(readOwnerLiveViewMode);
  const [tableStatusFilter, setTableStatusFilter] = useState<TableStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [soundOn, setSoundOn] = useState(true);

  useRegisterPanelPageSearch({
    placeholder: "Search order #, customer, phone…",
    value: search,
    onChange: setSearch,
  });

  const [selected, setSelected] = useState<TakeawayOrder | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [customPrepByOrder, setCustomPrepByOrder] = useState<Record<number, string>>({});
  const [showCustomPrepByOrder, setShowCustomPrepByOrder] = useState<Record<number, boolean>>({});
  const prepState = useMemo<OrderAcceptPrepState>(
    () => ({ prepByOrder, customPrepByOrder, showCustomPrepByOrder }),
    [prepByOrder, customPrepByOrder, showCustomPrepByOrder],
  );
  const prevPendingCount = useRef(0);
  const [aggregateTiles, setAggregateTiles] = useState<KdsAggregateTile[]>([]);
  const [expandedByOrder, setExpandedByOrder] = useState<Record<number, boolean>>({});

  const toggleCardExpanded = (orderId: number) => {
    setExpandedByOrder((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  useEffect(() => {
    try {
      localStorage.setItem(OWNER_LIVE_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const enabled = Boolean(restaurantId && branchId);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["delivery-orders", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-takeaway", restaurantId, branchId] });
    void queryClient.invalidateQueries({
      queryKey: ["owner-hub-takeaway-completed", restaurantId, branchId],
    });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-drive-through", restaurantId, branchId] });
    void queryClient.invalidateQueries({
      queryKey: ["owner-hub-drive-through-completed", restaurantId, branchId],
    });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-kds", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-kds-rail", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-kds-aggregate", restaurantId, branchId] });
  }, [queryClient, restaurantId, branchId]);

  const { pollIntervalMs: orderPollMs } = useBranchOrderLiveUpdates({
    branchId,
    enabled,
    pollIntervalMs: OWNER_POLL.LIVE_ORDERS_MS,
    onUpdate: invalidate,
  });

  const { pollIntervalMs: kdsPollMs } = useBranchKdsLiveUpdates({
    restaurantId,
    branchId,
    enabled,
    pollIntervalMs: OWNER_POLL.LIVE_ORDERS_MS,
    onUpdate: (payload) => {
      if (payload.aggregates) {
        setAggregateTiles(payload.aggregates);
      }
      invalidate();
    },
  });

  const pollIntervalMs = kdsPollMs ?? orderPollMs;

  const queueQueries = useQueries({
    queries: tabs.map((tab) => ({
      queryKey: ["delivery-orders", restaurantId, branchId, tab.key],
      queryFn: () => deliveryOrdersApi.list(restaurantId!, branchId!, { queue: tab.key }),
      enabled: enabled && serviceChannel === "delivery",
      refetchInterval: pollIntervalMs,
    })),
  });

  const takeawayQuery = useQuery({
    queryKey: ["owner-hub-takeaway", restaurantId, branchId],
    queryFn: () => takeawayApi.getQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "takeaway",
    refetchInterval: pollIntervalMs,
  });

  const takeawayCompletedQuery = useQuery({
    queryKey: ["owner-hub-takeaway-completed", restaurantId, branchId],
    queryFn: () => takeawayApi.getQueue(restaurantId!, branchId!, undefined, { queue: "completed" }),
    enabled: enabled && serviceChannel === "takeaway",
    refetchInterval: pollIntervalMs,
  });

  const driveThroughQuery = useQuery({
    queryKey: ["owner-hub-drive-through", restaurantId, branchId],
    queryFn: () => driveThroughApi.getOwnerQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "drive_through",
    refetchInterval: pollIntervalMs,
  });

  const driveThroughCompletedQuery = useQuery({
    queryKey: ["owner-hub-drive-through-completed", restaurantId, branchId],
    queryFn: () =>
      driveThroughApi.getOwnerQueue(restaurantId!, branchId!, { queue: "completed" }),
    enabled: enabled && serviceChannel === "drive_through",
    refetchInterval: pollIntervalMs,
  });

  const dineInQuery = useQuery({
    queryKey: ["owner-hub-kds", restaurantId, branchId],
    queryFn: () => kdsApi.getQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "dine_in" && viewMode !== "rail",
    refetchInterval: pollIntervalMs,
  });

  const kdsRailQuery = useQuery({
    queryKey: ["owner-kds-rail", restaurantId, branchId],
    queryFn: () => kdsApi.getQueue(restaurantId!, branchId!),
    enabled: enabled && viewMode === "rail",
    refetchInterval: pollIntervalMs,
  });

  useQuery({
    queryKey: ["owner-kds-aggregate", restaurantId, branchId],
    queryFn: async () => {
      const tiles = await kdsApi.getAggregate(restaurantId!, branchId!);
      setAggregateTiles(tiles);
      return tiles;
    },
    enabled: enabled && viewMode === "rail",
    refetchInterval: pollIntervalMs,
  });

  const channelOrders = useMemo(() => {
    if (serviceChannel === "takeaway") return takeawayQuery.data ?? [];
    if (serviceChannel === "drive_through") return driveThroughQuery.data ?? [];
    if (serviceChannel === "dine_in") {
      return (dineInQuery.data ?? []).filter((order) => order.service_type === "dine_in");
    }
    return [];
  }, [serviceChannel, takeawayQuery.data, driveThroughQuery.data, dineInQuery.data]);

  const completedChannelOrders = useMemo(() => {
    if (serviceChannel === "takeaway") return takeawayCompletedQuery.data ?? [];
    if (serviceChannel === "drive_through") return driveThroughCompletedQuery.data ?? [];
    return [];
  }, [serviceChannel, takeawayCompletedQuery.data, driveThroughCompletedQuery.data]);

  const tabData = useMemo(() => {
    if (serviceChannel === "delivery") {
      const map = {} as Record<TabKey, TakeawayOrder[]>;
      tabs.forEach((tab, i) => {
        map[tab.key] = queueQueries[i]?.data?.results ?? [];
      });
      return map;
    }

    const map = {} as Record<TabKey, TakeawayOrder[]>;
    tabs.forEach((tab) => {
      if (
        tab.key === "completed" &&
        (serviceChannel === "takeaway" || serviceChannel === "drive_through")
      ) {
        map[tab.key] = completedChannelOrders.filter((order) =>
          orderMatchesTab(order, tab.key, serviceChannel),
        );
        return;
      }
      map[tab.key] = channelOrders.filter((order) => orderMatchesTab(order, tab.key, serviceChannel));
    });
    return map;
  }, [serviceChannel, queueQueries, channelOrders, completedChannelOrders]);

  const filteredTabData = useMemo(() => {
    const map = {} as Record<TabKey, TakeawayOrder[]>;
    const newestFirst = (a: TakeawayOrder, b: TakeawayOrder) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    tabs.forEach((tab) => {
      map[tab.key] = (tabData[tab.key] ?? [])
        .filter((order) => orderMatchesSearch(order, search))
        .sort(newestFirst);
    });
    return map;
  }, [tabData, search]);

  const orders = filteredTabData[activeTab] ?? [];

  const railOrders = useMemo(() => {
    const term = search.toLowerCase().trim();
    return filterActiveKdsOrders(kdsRailQuery.data ?? []).filter((order) => {
      if (order.service_type !== serviceChannel) return false;
      if (!term) return true;
      return (
        order.order_number.toLowerCase().includes(term) ||
        getTakeawayCustomerLabel(order).toLowerCase().includes(term) ||
        (order.customer_phone ?? "").includes(term) ||
        (order.table_number ?? "").toLowerCase().includes(term) ||
        String(order.token_number ?? "").includes(term) ||
        (order.kiosk_name ?? "").toLowerCase().includes(term)
      );
    });
  }, [kdsRailQuery.data, serviceChannel, search]);

  const isLoading =
    viewMode === "rail"
      ? kdsRailQuery.isLoading
      : serviceChannel === "delivery"
      ? queueQueries.some((q) => q.isLoading)
      : serviceChannel === "takeaway"
        ? takeawayQuery.isLoading
        : serviceChannel === "drive_through"
          ? driveThroughQuery.isLoading
          : dineInQuery.isLoading;
  const isError =
    viewMode === "rail"
      ? kdsRailQuery.isError
      : serviceChannel === "delivery"
      ? queueQueries.some((q) => q.isError)
      : serviceChannel === "takeaway"
        ? takeawayQuery.isError
        : serviceChannel === "drive_through"
          ? driveThroughQuery.isError
          : dineInQuery.isError;

  const tabCounts = useMemo(
    () =>
      tabs.reduce(
        (acc, tab) => {
          acc[tab.key] = filteredTabData[tab.key]?.length ?? 0;
          return acc;
        },
        {} as Record<TabKey, number>,
      ),
    [filteredTabData],
  );

  const highlightedStat: TabKey | null =
    viewMode === "table" &&
    (tableStatusFilter === "all" || tableStatusFilter === "cancelled")
      ? null
      : viewMode === "table"
        ? (tableStatusFilter as TabKey)
        : activeTab;

  useEffect(() => {
    if (!soundOn) return;
    const pending = tabData.new?.filter((o) => o.status === "pending").length ?? 0;
    if (pending > prevPendingCount.current) {
      playChime();
    }
    prevPendingCount.current = pending;
  }, [tabData.new, soundOn]);

  const handleDriveThroughAction = async (
    order: TakeawayOrder,
    action: string,
    prepMinutes?: number,
  ) => {
    if (!restaurantId || !branchId) return;
    if (action === "accept") {
      const prep = prepMinutes ?? resolveAcceptPrepMinutes(order.id, prepState);
      if (!prep) {
        toast.error("Select a prep time before accepting");
        return;
      }
      setUpdatingId(order.id);
      try {
        await driveThroughApi.queueAction(restaurantId, branchId, order.id, action, {
          prep_minutes: prep,
        });
        toast.success("Order updated");
        setSelected(null);
        invalidate();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Update failed");
      } finally {
        setUpdatingId(null);
      }
      return;
    }

    setUpdatingId(order.id);
    try {
      await driveThroughApi.queueAction(
        restaurantId,
        branchId,
        order.id,
        action,
        action === "reject" ? { rejection_reason: "Rejected by restaurant" } : undefined,
      );
      toast.success("Order updated");
      setSelected(null);
      invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatus = async (
    order: TakeawayOrder,
    status: TakeawayOrderStatus,
    options?: { rejectionReason?: string; prepMinutes?: number },
  ) => {
    if (!restaurantId || !branchId) return;

    if (serviceChannel === "drive_through" && status === "rejected") {
      await handleDriveThroughAction(order, "reject");
      return;
    }

    const needsPrep = status === "accepted" || status === "confirmed";
    const prepMinutes = options?.prepMinutes ?? (needsPrep ? resolveAcceptPrepMinutes(order.id, prepState) : null);
    if (needsPrep && !prepMinutes) {
      toast.error("Select a prep time before accepting");
      return;
    }

    setUpdatingId(order.id);
    try {
      if (serviceChannel === "delivery") {
        await deliveryOrdersApi.updateStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
          ...(options?.rejectionReason ? { rejection_reason: options.rejectionReason } : {}),
        });
      } else if (serviceChannel === "takeaway") {
        await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
          ...(options?.rejectionReason ? { rejection_reason: options.rejectionReason } : {}),
        });
      } else if (serviceChannel === "dine_in") {
        await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
        });
      }
      toast.success(status === "rejected" ? "Order rejected" : "Order updated");
      setSelected(null);
      invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setUpdatingId(null);
    }
  };

  const prepSelectorHandlers = {
    onSelectPreset: (orderId: number, minutes: number) => {
      setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }));
      setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: false }));
    },
    onSelectCustom: (orderId: number) => {
      setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: true }));
    },
    onCustomChange: (orderId: number, value: string) => {
      setCustomPrepByOrder((prev) => ({ ...prev, [orderId]: value }));
    },
  };

  const renderPendingAccept = (order: TakeawayOrder, acceptStatus: TakeawayOrderStatus) => {
    const prepMinutes = resolveAcceptPrepMinutes(order.id, prepState);
    return (
      <div className="space-y-2">
        <OrderAcceptPrepSelector
          orderId={order.id}
          state={prepState}
          {...prepSelectorHandlers}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            className="flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]"
            disabled={updatingId === order.id || !prepMinutes}
            onClick={() => {
              if (!prepMinutes) return;
              void handleStatus(order, acceptStatus, { prepMinutes });
            }}
          >
            {updatingId === order.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Accept"
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
            disabled={updatingId === order.id}
            onClick={() =>
              void handleStatus(order, "rejected", { rejectionReason: "Rejected by restaurant" })
            }
          >
            Reject
          </Button>
        </div>
      </div>
    );
  };

  const renderPendingDriveThroughAccept = (order: TakeawayOrder) => {
    const prepMinutes = resolveAcceptPrepMinutes(order.id, prepState);
    return (
      <div className="space-y-2">
        <OrderAcceptPrepSelector
          orderId={order.id}
          state={prepState}
          {...prepSelectorHandlers}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            className="flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]"
            disabled={updatingId === order.id || !prepMinutes}
            onClick={() => {
              if (!prepMinutes) return;
              void handleDriveThroughAction(order, "accept", prepMinutes);
            }}
          >
            {updatingId === order.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Accept"
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
            disabled={updatingId === order.id}
            onClick={() => void handleDriveThroughAction(order, "reject")}
          >
            Reject
          </Button>
        </div>
      </div>
    );
  };

  const resolveCardAction = (order: TakeawayOrder) => {
    if (serviceChannel === "takeaway") {
      const action = getTakeawayQueueAction(order.status);
      return action ? { type: "status" as const, status: action.nextStatus, label: action.actionLabel } : null;
    }
    if (serviceChannel === "dine_in") {
      const action = dineInNextAction[order.status];
      return action ? { type: "status" as const, status: action.status, label: action.label } : null;
    }
    if (serviceChannel === "drive_through") {
      const action = driveThroughAction(order);
      return action ? { type: "drive_action" as const, action: action.action, label: action.label } : null;
    }
    const action = nextAction[order.status];
    return action ? { type: "status" as const, status: action.status, label: action.label } : null;
  };

  const handleAdvanceOrder = async (order: TakeawayOrder) => {
    const cardAction = resolveCardAction(order);
    if (!cardAction) return;
    if (cardAction.type === "drive_action") {
      await handleDriveThroughAction(order, cardAction.action);
    } else {
      await handleStatus(order, cardAction.status);
    }
  };

  const handleStatClick = (tab: TabKey) => {
    if (viewMode === "table" && tableStatusFilter === tab) {
      setTableStatusFilter("all");
      return;
    }
    setActiveTab(tab);
    if (viewMode === "table") {
      setTableStatusFilter(tab);
    }
  };

  const handleViewModeChange = (mode: OwnerLiveViewMode) => {
    setViewMode(mode);
    if (mode === "table") {
      setTableStatusFilter(activeTab);
    }
  };

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border bg-white p-8 text-center text-slate-600">
          Select a restaurant and branch from the panel to manage delivery orders.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {/* Header */}
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800">Live Orders</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
              Live
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{channelSubtitle[serviceChannel]}</p>
        </div>

        {/* Toolbar: channel filters · search · view toggles */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex flex-wrap gap-1.5">
            {SERVICE_CHANNELS.map((channel) => (
              <Button
                key={channel.key}
                size="sm"
                variant={serviceChannel === channel.key ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-lg px-2.5 text-xs",
                  serviceChannel === channel.key && "bg-[#f05a28] hover:bg-[#d94f21]",
                )}
                onClick={() => {
                  setServiceChannel(channel.key);
                  setActiveTab("new");
                  setTableStatusFilter("new");
                  setSelected(null);
                }}
              >
                {channel.label}
              </Button>
            ))}
          </div>

          <div className="relative min-w-0 flex-1 basis-[200px] sm:max-w-[340px]">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search order #, customer, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 rounded-lg border-slate-200 bg-white pl-8 text-sm"
            />
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {viewModes.map((mode) => {
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => handleViewModeChange(mode.key)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-all",
                      viewMode === mode.key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{mode.label}</span>
                  </button>
                );
              })}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-lg px-2.5 text-xs"
              onClick={() => setSoundOn((v) => !v)}
            >
              <BellRing className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">{soundOn ? "Sound On" : "Sound Off"}</span>
            </Button>
          </div>
        </div>

        {/* Compact status stat bar — hidden in kitchen rail monitor view */}
        {viewMode !== "rail" ? (
        <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            const count = tabCounts[tab.key];
            const isActive = highlightedStat === tab.key;
            const isNew = tab.key === "new";
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleStatClick(tab.key)}
                className={cn(
                  "flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2 py-2 transition-colors sm:gap-2 sm:px-3",
                  index > 0 && "border-l border-slate-200",
                  isActive && "bg-orange-50",
                  !isActive && isNew && count > 0 && "bg-orange-50/40",
                  !isActive && !isNew && "hover:bg-slate-50",
                )}
              >
                <Icon
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    isActive || (isNew && count > 0) ? "text-[#f05a28]" : "text-slate-400",
                  )}
                />
                <span
                  className={cn(
                    "truncate text-xs font-medium",
                    isActive || (isNew && count > 0) ? "text-[#f05a28]" : "text-slate-600",
                  )}
                >
                  {tab.label}
                </span>
                <span
                  className={cn(
                    "shrink-0 text-sm font-bold tabular-nums",
                    isActive || (isNew && count > 0) ? "text-[#f05a28]" : "text-slate-800",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        ) : null}

        {/* Order list */}
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : isError ? (
          <p className="py-10 text-center text-red-600">Failed to load orders</p>
        ) : viewMode === "rail" ? (
          <div className="flex flex-col gap-2">
            <StaffKdsAggregateStrip tiles={aggregateTiles} readOnly />
            <div className="min-h-0 flex-1">
              <StaffKdsTicketRail
                orders={railOrders}
                readOnly
                onSelectOrder={(order) => setSelected(order)}
              />
            </div>
          </div>
        ) : viewMode === "kanban" ? (
          <LiveOrdersKanbanView
              tabData={filteredTabData}
              updatingId={updatingId}
              prepState={prepState}
              onSelectPrepPreset={prepSelectorHandlers.onSelectPreset}
              onSelectPrepCustom={prepSelectorHandlers.onSelectCustom}
              onPrepCustomChange={prepSelectorHandlers.onCustomChange}
              onStatus={handleStatus}
              onAdvanceOrder={handleAdvanceOrder}
              onDriveThroughAction={handleDriveThroughAction}
              onSelectOrder={setSelected}
          />
        ) : viewMode === "table" ? (
          <LiveOrdersTableView
              tabData={filteredTabData}
              statusFilter={tableStatusFilter}
              updatingId={updatingId}
              onAdvanceOrder={handleAdvanceOrder}
              onSelectOrder={setSelected}
          />
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-14 text-center">
            <ChefHat className="mx-auto mb-3 h-12 w-12 text-slate-200" />
            <p className="font-medium text-slate-600">
              {search.trim() ? "No orders match your search" : `No ${activeTab} orders`}
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {search.trim()
                ? "Try a different search term or clear the filter"
                : `New ${SERVICE_CHANNELS.find((c) => c.key === serviceChannel)?.label.toLowerCase()} orders will appear here automatically`}
            </p>
          </div>
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => {
              const status = getOrderStatusDisplay(order.status);
              const action = resolveCardAction(order);
              const itemLines = formatOrderItemsList(order);
              const sourceBadge = getTakeawayOrderSourceBadge(order);
              const isDriveThrough =
                serviceChannel === "drive_through" || order.service_type === "drive_through";
              const expanded = Boolean(expandedByOrder[order.id]);
              const stale = isStaleNewOrder(order);

              return (
                <article
                  key={order.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleCardExpanded(order.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleCardExpanded(order.id);
                    }
                  }}
                  className={cn(
                    "box-border w-full min-w-0 cursor-pointer overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:border-orange-200 hover:shadow-md",
                    order.status === "pending" && !stale && "border-l-4 border-l-[#f05a28]",
                    stale && "border-l-4 border-l-red-600 ring-1 ring-red-100",
                  )}
                >
                  <div className="p-4">
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(order);
                        }}
                        className="min-w-0 text-left hover:text-orange-600"
                      >
                        <p className="font-bold text-slate-900">#{order.order_number}</p>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCardExpanded(order.id);
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                        aria-label={expanded ? "Collapse details" : "Expand details"}
                      >
                        <ChevronDown
                          className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")}
                        />
                      </button>
                    </div>

                    {stale ? (
                      <div className="mb-2.5 flex items-center gap-1.5 rounded-md bg-red-100/80 px-2 py-1 text-[11px] font-semibold text-red-800">
                        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
                        Stale — needs attention
                      </div>
                    ) : null}
                    <ul className="space-y-1.5">
                      {itemLines.slice(0, 4).map((line) => (
                        <li
                          key={`${line.label}-${line.note ?? ""}`}
                          className="flex justify-between gap-2 text-sm text-slate-700"
                        >
                          <span className="min-w-0 truncate">
                            <span className="font-bold text-slate-900">{line.qty}×</span> {line.label}
                          </span>
                          <span className="shrink-0 text-xs text-slate-400">₹{line.total}</span>
                        </li>
                      ))}
                      {itemLines.length > 4 ? (
                        <li className="text-xs text-slate-400">+{itemLines.length - 4} more items</li>
                      ) : null}
                    </ul>

                    <div
                      className={cn(
                        "mt-0 max-h-0 overflow-hidden opacity-0 transition-all duration-200",
                        expanded && "mt-3 max-h-[480px] opacity-100",
                      )}
                    >
                      <div className="space-y-2.5 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge className={cn("border text-[10px]", status.className)}>
                            {status.label}
                          </Badge>
                          {sourceBadge ? (
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                                sourceBadge.className,
                              )}
                            >
                              {sourceBadge.label}
                            </span>
                          ) : null}
                        </div>

                        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                          <UserRound className="h-3.5 w-3.5 text-slate-400" />
                          {getTakeawayCustomerLabel(order)}
                        </p>

                        <p className="text-xs text-slate-500">
                          {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                        </p>

                        {isDriveThrough ? (
                          <div className="space-y-1 rounded-lg border border-violet-100 bg-violet-50/40 p-2.5">
                            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                              <CarFront className="h-3.5 w-3.5 text-orange-500" />
                              <span className="font-medium">
                                {order.customer_vehicle_number || "—"}
                              </span>
                              {order.queue_position ? (
                                <span className="text-xs text-slate-500">
                                  Lane #{order.queue_position}
                                </span>
                              ) : null}
                              {order.arrived ? (
                                <Badge className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700">
                                  Arrived
                                </Badge>
                              ) : null}
                            </p>
                            <p className="text-xs text-slate-500">{formatDriveThroughVehicle(order)}</p>
                          </div>
                        ) : null}

                        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                          <p className="text-lg font-bold text-[#f05a28]">
                            ₹{parseFloat(order.total_amount).toFixed(0)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className={cn(
                      "max-h-0 overflow-hidden border-t bg-slate-50/50 opacity-0 transition-all duration-200",
                      expanded && "max-h-64 opacity-100",
                    )}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-4 py-3">
                      {order.status === "pending" && serviceChannel !== "drive_through" ? (
                        renderPendingAccept(
                          order,
                          serviceChannel === "takeaway"
                            ? "accepted"
                            : serviceChannel === "dine_in"
                              ? "accepted"
                              : "confirmed",
                        )
                      ) : order.status === "pending" && serviceChannel === "drive_through" ? (
                        renderPendingDriveThroughAccept(order)
                      ) : action ? (
                        <Button
                          size="sm"
                          className="w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
                          disabled={updatingId === order.id}
                          onClick={() => {
                            if (action.type === "drive_action") {
                              void handleDriveThroughAction(order, action.action);
                            } else {
                              void handleStatus(order, action.status);
                            }
                          }}
                        >
                          {updatingId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            action.label
                          )}
                        </Button>
                      ) : (
                        <p className="text-center text-xs text-slate-400">No action needed</p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </motion.div>

      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          {selected ? (
            <>
              <SheetHeader>
                <SheetTitle>Order #{selected.order_number}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold">{getTakeawayCustomerLabel(selected)}</p>
                      {(() => {
                        const sheetBadge = getTakeawayOrderSourceBadge(selected);
                        return sheetBadge ? (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                              sheetBadge.className,
                            )}
                          >
                            {sheetBadge.label}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    {selected.customer_phone ? (
                      <p className="text-muted-foreground">{selected.customer_phone}</p>
                    ) : null}
                  </div>
                  <Badge className={cn("border", getOrderStatusDisplay(selected.status).className)}>
                    {getOrderStatusDisplay(selected.status).label}
                  </Badge>
                </div>

                {(serviceChannel === "drive_through" ||
                  selected.service_type === "drive_through") && (
                  <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3 space-y-2">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <CarFront className="h-4 w-4 text-orange-500" />
                      Vehicle
                    </p>
                    <p className="text-slate-700">{formatDriveThroughVehicle(selected)}</p>
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <p>
                        Type:{" "}
                        <span className="font-medium text-slate-800">
                          {selected.customer_vehicle_type || "—"}
                        </span>
                      </p>
                      <p>
                        Number:{" "}
                        <span className="font-medium text-slate-800">
                          {selected.customer_vehicle_number || "—"}
                        </span>
                      </p>
                      <p>
                        Color:{" "}
                        <span className="font-medium text-slate-800">
                          {selected.customer_vehicle_color || "—"}
                        </span>
                      </p>
                      <p>
                        Nickname:{" "}
                        <span className="font-medium text-slate-800">
                          {selected.customer_vehicle_nickname || "—"}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                      {selected.queue_position ? (
                        <span>Lane #{selected.queue_position}</span>
                      ) : null}
                      {selected.pickup_slot ? (
                        <span>Slot: {selected.pickup_slot}</span>
                      ) : null}
                      {selected.pickup_minutes != null ? (
                        <span>Pickup in {selected.pickup_minutes} min</span>
                      ) : null}
                      {selected.arrived ? (
                        <Badge className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700">
                          Arrived
                          {selected.arrived_at
                            ? ` · ${formatDistanceToNow(new Date(selected.arrived_at), {
                                addSuffix: true,
                              })}`
                            : ""}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border p-3">
                  <p className="mb-2 font-semibold text-slate-800">Order items</p>
                  <div className="divide-y">
                    {selected.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <span>
                          <span className="font-semibold">{item.quantity}×</span>{" "}
                          {item.menu_item_name}
                          {item.variant_name ? ` (${item.variant_name})` : ""}
                        </span>
                        <span className="shrink-0">₹{formatMoneyAmount(item.item_total)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 border-t pt-2 font-bold text-[#f05a28]">
                    Total ₹{parseFloat(selected.total_amount).toFixed(0)}
                  </p>
                </div>

                {selected.special_instructions?.trim() ? (
                  <div className="rounded-xl border border-slate-100 bg-white p-3 text-sm text-slate-600">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Instructions</p>
                    <p className="mt-1">{selected.special_instructions}</p>
                  </div>
                ) : null}

                {selected.delivery_address_text ? (
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="mb-1 flex items-center gap-1 font-medium text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-[#f05a28]" />
                      Delivery address
                    </p>
                    <p className="text-slate-600">{selected.delivery_address_text}</p>
                  </div>
                ) : null}

                <div className={selected.status === "pending" ? "w-full" : "flex gap-2"}>
                  {selected.status === "pending" && serviceChannel === "drive_through" ? (
                    renderPendingDriveThroughAccept(selected)
                  ) : selected.status === "pending" ? (
                    renderPendingAccept(
                      selected,
                      serviceChannel === "takeaway"
                        ? "accepted"
                        : serviceChannel === "dine_in"
                          ? "accepted"
                          : "confirmed",
                    )
                  ) : (() => {
                    const sheetAction = resolveCardAction(selected);
                    if (!sheetAction) return null;
                    return (
                      <Button
                        className="w-full bg-[#f05a28] text-white"
                        disabled={updatingId === selected.id}
                        onClick={() => {
                          if (sheetAction.type === "drive_action") {
                            void handleDriveThroughAction(selected, sheetAction.action);
                          } else {
                            void handleStatus(selected, sheetAction.status);
                          }
                        }}
                      >
                        {sheetAction.label}
                      </Button>
                    );
                  })()}
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </OwnerPanelLayout>
  );
};

export default OwnerLiveOrders;
