import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
<<<<<<< HEAD
import { formatDistanceToNow } from "date-fns";
import {
  BellRing,
  ChefHat,
  Clock,
  Loader2,
  MapPin,
  Package,
  UtensilsCrossed,
  UserRound,
} from "lucide-react";
=======
import { format } from "date-fns";
import { BellRing, Clock, Loader2, MapPin } from "lucide-react";
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
import { motion } from "framer-motion";
import { toast } from "sonner";

import LiveOrdersKanbanView from "@/components/live-orders/LiveOrdersKanbanView";
import LiveOrdersTableView from "@/components/live-orders/LiveOrdersTableView";
import LiveOrderActionBar from "@/components/live-orders/LiveOrderActionBar";
import {
  formatCurrency,
  getOrderAction,
  KDS_VIEW_STORAGE_KEY,
  kdsQueues,
  serviceTypeBadgeClass,
  serviceTypeLabel,
  type KdsQueueKey,
  type KdsViewMode,
  type TableStatusFilter,
} from "@/components/live-orders/liveOrderKdsUtils";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { getOrderStatusDisplay } from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBranchContext } from "@/hooks/useBranchContext";
<<<<<<< HEAD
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
import { getTakeawayQueueAction } from "@/lib/takeawayQueue";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
=======
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
import { cn } from "@/lib/utils";
import { deliveryOrdersApi } from "@/services/deliveryOrdersApi";
import { driveThroughApi } from "@/services/driveThroughApi";
import { kdsApi } from "@/services/kdsApi";
<<<<<<< HEAD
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

=======
import { liveOrdersApi } from "@/services/liveOrdersApi";
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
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

const formatReadyLabel = (order: TakeawayOrder) => {
  const readyAt = order.estimated_ready_at || order.estimated_ready_time;
  if (readyAt) {
    return `Ready by ${format(new Date(readyAt), "h:mm a")}`;
  }
  if (order.scheduled_pickup_time) {
    return `Pickup requested ${format(new Date(order.scheduled_pickup_time), "h:mm a")}`;
  }
  if (
    order.status === "pending" &&
    (order.service_type === "drive_through" ||
      order.service_type === "takeaway" ||
      order.service_type === "dine_in")
  ) {
    return "Set prep time when you accept";
  }
  return null;
};

const readStoredViewMode = (): KdsViewMode => {
  try {
    const stored = localStorage.getItem(KDS_VIEW_STORAGE_KEY);
    return stored === "table" ? "table" : "kanban";
  } catch {
    return "kanban";
  }
};

const OwnerLiveOrders = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
<<<<<<< HEAD
  const [serviceChannel, setServiceChannel] = useState<ServiceChannel>("delivery");
  const [activeTab, setActiveTab] = useState<TabKey>("new");
=======
  const [viewMode, setViewMode] = useState<KdsViewMode>(readStoredViewMode);
  const [tableStatusFilter, setTableStatusFilter] = useState<TableStatusFilter>("all");
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
  const [soundOn, setSoundOn] = useState(true);
  const [selected, setSelected] = useState<TakeawayOrder | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const prevPendingCount = useRef(0);

  const enabled = Boolean(restaurantId && branchId);

  const driveThroughSettingsQuery = useQuery({
    queryKey: ["owner-drive-through-settings", restaurantId, branchId],
    queryFn: () => driveThroughApi.getSettings(restaurantId!, branchId!),
    enabled,
  });
  const defaultPrepMinutes = driveThroughSettingsQuery.data?.asap_prep_minutes ?? 20;

  const queueQueries = useQueries({
<<<<<<< HEAD
    queries: tabs.map((tab) => ({
      queryKey: ["delivery-orders", restaurantId, branchId, tab.key],
      queryFn: () => deliveryOrdersApi.list(restaurantId!, branchId!, { queue: tab.key }),
      enabled: enabled && serviceChannel === "delivery",
      refetchInterval: OWNER_POLL.LIVE_ORDERS_MS,
=======
    queries: kdsQueues.map((tab) => ({
      queryKey: ["live-orders", restaurantId, branchId, tab.key],
      queryFn: () => liveOrdersApi.list(restaurantId!, branchId!, { queue: tab.key }),
      enabled,
      refetchInterval: 5_000,
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
    })),
  });

  const takeawayQuery = useQuery({
    queryKey: ["owner-hub-takeaway", restaurantId, branchId],
    queryFn: () => takeawayApi.getQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "takeaway",
    refetchInterval: OWNER_POLL.LIVE_ORDERS_MS,
  });

  const driveThroughQuery = useQuery({
    queryKey: ["owner-hub-drive-through", restaurantId, branchId],
    queryFn: () => driveThroughApi.getOwnerQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "drive_through",
    refetchInterval: OWNER_POLL.LIVE_ORDERS_MS,
  });

  const dineInQuery = useQuery({
    queryKey: ["owner-hub-kds", restaurantId, branchId],
    queryFn: () => kdsApi.getQueue(restaurantId!, branchId!),
    enabled: enabled && serviceChannel === "dine_in",
    refetchInterval: OWNER_POLL.LIVE_ORDERS_MS,
  });

  const channelOrders = useMemo(() => {
    if (serviceChannel === "takeaway") return takeawayQuery.data ?? [];
    if (serviceChannel === "drive_through") return driveThroughQuery.data ?? [];
    if (serviceChannel === "dine_in") return dineInQuery.data ?? [];
    return [];
  }, [serviceChannel, takeawayQuery.data, driveThroughQuery.data, dineInQuery.data]);

  const tabData = useMemo(() => {
<<<<<<< HEAD
    if (serviceChannel === "delivery") {
      const map = {} as Record<TabKey, TakeawayOrder[]>;
      tabs.forEach((tab, i) => {
        map[tab.key] = queueQueries[i]?.data?.results ?? [];
      });
      return map;
    }

    const map = {} as Record<TabKey, TakeawayOrder[]>;
    tabs.forEach((tab) => {
      map[tab.key] = channelOrders.filter((order) => orderMatchesTab(order, tab.key, serviceChannel));
=======
    const map = {} as Record<KdsQueueKey, TakeawayOrder[]>;
    kdsQueues.forEach((tab, i) => {
      map[tab.key] = queueQueries[i]?.data?.results ?? [];
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
    });
    return map;
  }, [serviceChannel, queueQueries, channelOrders]);

<<<<<<< HEAD
  const orders = tabData[activeTab] ?? [];
  const isLoading =
    serviceChannel === "delivery"
      ? queueQueries.some((q) => q.isLoading)
      : serviceChannel === "takeaway"
        ? takeawayQuery.isLoading
        : serviceChannel === "drive_through"
          ? driveThroughQuery.isLoading
          : dineInQuery.isLoading;
  const isError =
    serviceChannel === "delivery"
      ? queueQueries.some((q) => q.isError)
      : serviceChannel === "takeaway"
        ? takeawayQuery.isError
        : serviceChannel === "drive_through"
          ? driveThroughQuery.isError
          : dineInQuery.isError;
=======
  const isLoading = queueQueries.some((q) => q.isLoading);
  const isError = queueQueries.some((q) => q.isError);
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365

  const tabCounts = useMemo(
    () =>
      kdsQueues.reduce(
        (acc, tab) => {
          acc[tab.key] = tabData[tab.key]?.length ?? 0;
          return acc;
        },
        {} as Record<KdsQueueKey, number>,
      ),
    [tabData],
  );

  const invalidate = useCallback(() => {
<<<<<<< HEAD
    void queryClient.invalidateQueries({ queryKey: ["delivery-orders", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-takeaway", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-drive-through", restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ["owner-hub-kds", restaurantId, branchId] });
=======
    void queryClient.invalidateQueries({ queryKey: ["live-orders", restaurantId, branchId] });
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
  }, [queryClient, restaurantId, branchId]);

  useEffect(() => {
    try {
      localStorage.setItem(KDS_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  useEffect(() => {
    if (!soundOn) return;
    const pending = tabData.new?.filter((o) => o.status === "pending").length ?? 0;
    if (pending > prevPendingCount.current) {
      playChime();
    }
    prevPendingCount.current = pending;
  }, [tabData.new, soundOn]);

  const handleStatus = async (
    order: TakeawayOrder,
    status: TakeawayOrderStatus,
    rejectionReason?: string,
  ) => {
    if (!restaurantId || !branchId) return;
    const prepMinutes = prepByOrder[order.id] ?? defaultPrepMinutes;
    if (
      (status === "confirmed" || status === "accepted") &&
      (!prepMinutes || prepMinutes < 1)
    ) {
      toast.error("Select a prep time before accepting");
      return;
    }
    setUpdatingId(order.id);
    try {
<<<<<<< HEAD
      if (serviceChannel === "delivery") {
        await deliveryOrdersApi.updateStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
        });
      } else if (serviceChannel === "takeaway") {
        await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
        });
      } else if (serviceChannel === "dine_in") {
        await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
=======
      if (order.service_type === "drive_through") {
        if (status === "confirmed") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "accept", {
            prep_minutes: prepMinutes,
          });
        } else if (status === "rejected") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "reject", {
            rejection_reason: rejectionReason || "Rejected by restaurant",
          });
        } else if (status === "preparing") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "preparing");
        } else if (status === "ready") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "ready");
        } else if (status === "ready_for_pickup") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "at_window");
        } else if (status === "picked_up") {
          await driveThroughApi.queueAction(restaurantId, branchId, order.id, "collected");
        }
      } else if (order.service_type === "takeaway") {
        await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...((status === "confirmed" || status === "accepted") ? { prep_minutes: prepMinutes } : {}),
          ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
        });
      } else if (order.service_type === "dine_in") {
        const targetStatus =
          status === "confirmed" ? "accepted" : status;
        await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
          status: targetStatus,
          version: order.version,
          ...((targetStatus === "accepted" || targetStatus === "confirmed")
            ? { prep_minutes: prepMinutes }
            : {}),
          ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
        });
      } else {
        await deliveryOrdersApi.updateStatus(restaurantId, branchId, order.id, {
          status,
          version: order.version,
          ...((status === "confirmed" || status === "accepted") ? { prep_minutes: prepMinutes } : {}),
          ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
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

  const handleDriveThroughAction = async (order: TakeawayOrder, action: string) => {
    if (!restaurantId || !branchId) return;
    setUpdatingId(order.id);
    try {
      await driveThroughApi.queueAction(restaurantId, branchId, order.id, action);
      toast.success("Order updated");
      setSelected(null);
      invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setUpdatingId(null);
    }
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

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border bg-white p-8 text-center text-slate-600">
          Select a restaurant and branch from the panel to manage live orders.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <motion.div
        className="flex h-[calc(100vh-4.5rem)] min-h-0 flex-col gap-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
<<<<<<< HEAD
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-800">Live Orders</h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
                Live
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">{channelSubtitle[serviceChannel]}</p>
=======
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-lg font-bold text-slate-800 sm:text-xl">Live Orders</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
              Live
            </span>
          </div>

          <div className="hidden flex-1 items-center justify-center gap-1.5 md:flex">
            {kdsQueues.map((tab) => {
              const Icon = tab.icon;
              const count = tabCounts[tab.key];
              return (
                <div
                  key={tab.key}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1"
                >
                  <Icon className={cn("h-3.5 w-3.5", tab.accent)} />
                  <span className="text-[10px] font-semibold uppercase text-slate-500">{tab.label}</span>
                  <span className="text-sm font-bold text-slate-800">{count}</span>
                </div>
              );
            })}
          </div>

          <div className="ml-auto flex items-center gap-2">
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
              className="h-8 rounded-lg px-2.5 sm:px-3"
              onClick={() => setSoundOn((v) => !v)}
            >
              <BellRing className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">{soundOn ? "Sound On" : "Sound Off"}</span>
            </Button>
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
          </div>
        </div>

<<<<<<< HEAD
        <div className="flex flex-wrap gap-2">
          {SERVICE_CHANNELS.map((channel) => (
            <Button
              key={channel.key}
              size="sm"
              variant={serviceChannel === channel.key ? "default" : "outline"}
              className={cn(serviceChannel === channel.key && "bg-[#f05a28] hover:bg-[#d94f21]")}
              onClick={() => {
                setServiceChannel(channel.key);
                setActiveTab("new");
                setSelected(null);
              }}
            >
              {channel.label}
            </Button>
          ))}
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tabs.map((tab) => {
=======
        <div className="grid shrink-0 grid-cols-4 gap-1.5 md:hidden">
          {kdsQueues.map((tab) => {
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
            const Icon = tab.icon;
            const count = tabCounts[tab.key];
            return (
              <div
                key={tab.key}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-2 py-1.5"
              >
                <Icon className={cn("h-3.5 w-3.5", tab.accent)} />
                <span className="text-sm font-bold text-slate-800">{count}</span>
              </div>
            );
          })}
        </div>

<<<<<<< HEAD
        {/* Order list */}
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : isError ? (
          <p className="py-10 text-center text-red-600">Failed to load orders</p>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-14 text-center">
            <ChefHat className="mx-auto mb-3 h-12 w-12 text-slate-200" />
            <p className="font-medium text-slate-600">No {activeTab} orders</p>
            <p className="mt-1 text-sm text-slate-400">
              New {SERVICE_CHANNELS.find((c) => c.key === serviceChannel)?.label.toLowerCase()} orders will appear here automatically
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => {
              const status = getOrderStatusDisplay(order.status);
              const action = resolveCardAction(order);
              const itemLines = formatOrderItemsList(order);

              return (
                <article
                  key={order.id}
                  className={cn(
                    "overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-md",
                    order.status === "pending" && "border-l-4 border-l-[#f05a28]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(order)}
                    className="w-full p-4 text-left"
                  >
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">#{order.order_number}</p>
                        <p className="text-xs text-slate-500">
                          {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <Badge className={cn("shrink-0 border text-[10px]", status.className)}>
                        {status.label}
                      </Badge>
                    </div>

                    <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                      <UserRound className="h-3.5 w-3.5 text-slate-400" />
                      {order.customer_name}
                    </p>

                    <div className="rounded-xl border border-orange-100/80 bg-gradient-to-br from-orange-50/80 to-white p-3">
                      <p className="mb-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#f05a28]">
                        <UtensilsCrossed className="h-3 w-3" />
                        Items
                      </p>
                      <ul className="space-y-1">
                        {itemLines.slice(0, 3).map((line) => (
                          <li
                            key={line.label}
                            className="flex justify-between gap-2 text-sm text-slate-700"
                          >
                            <span className="truncate">
                              <span className="font-bold text-slate-900">{line.qty}×</span>{" "}
                              {line.label}
                            </span>
                            <span className="shrink-0 text-xs text-slate-400">₹{line.total}</span>
                          </li>
                        ))}
                        {itemLines.length > 3 ? (
                          <li className="text-xs text-slate-400">
                            +{itemLines.length - 3} more items
                          </li>
                        ) : null}
                      </ul>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <p className="text-lg font-bold text-[#f05a28]">
                        ₹{parseFloat(order.total_amount).toFixed(0)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                      </p>
                    </div>
                  </button>

                  <div className="border-t bg-slate-50/50 px-4 py-3">
                    {order.status === "pending" && serviceChannel !== "drive_through" ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]"
                          disabled={updatingId === order.id}
                          onClick={() =>
                            void handleStatus(
                              order,
                              serviceChannel === "takeaway" ? "accepted" : "confirmed",
                            )
                          }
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
                            void handleStatus(order, "rejected", "Rejected by restaurant")
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    ) : order.status === "pending" && serviceChannel === "drive_through" ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]"
                          disabled={updatingId === order.id}
                          onClick={() => void handleDriveThroughAction(order, "accept")}
                        >
                          Accept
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
                </article>
              );
            })}
          </div>
        )}
=======
        <div className="min-h-0 flex-1">
          {isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : isError ? (
            <p className="py-10 text-center text-red-600">Failed to load orders</p>
          ) : viewMode === "kanban" ? (
            <LiveOrdersKanbanView
              tabData={tabData}
              updatingId={updatingId}
              defaultPrepMinutes={defaultPrepMinutes}
              prepByOrder={prepByOrder}
              onPrepChange={(orderId, minutes) =>
                setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }))
              }
              onStatus={handleStatus}
              onSelectOrder={setSelected}
            />
          ) : (
            <LiveOrdersTableView
              tabData={tabData}
              statusFilter={tableStatusFilter}
              onStatusFilterChange={setTableStatusFilter}
              updatingId={updatingId}
              onStatus={handleStatus}
              onSelectOrder={setSelected}
            />
          )}
        </div>
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
      </motion.div>

      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          {selected ? (() => {
            const selectedAction = getOrderAction(selected);
            return (
              <>
                <SheetHeader>
                  <SheetTitle>Order #{selected.order_number}</SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-4 text-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">{selected.customer_name}</p>
                      {selected.customer_phone ? (
                        <p className="text-muted-foreground">{selected.customer_phone}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge className={cn("border", serviceTypeBadgeClass(selected.service_type))}>
                        {serviceTypeLabel(selected.service_type)}
                      </Badge>
                      <Badge className={cn("border", getOrderStatusDisplay(selected.status).className)}>
                        {getOrderStatusDisplay(selected.status).label}
                      </Badge>
                    </div>
                  </div>

                  {formatReadyLabel(selected) ? (
                    <p className="flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 font-medium text-[#f05a28]">
                      <Clock className="h-4 w-4" />
                      {formatReadyLabel(selected)}
                    </p>
<<<<<<< HEAD
                    <p className="text-slate-600">{selected.delivery_address_text}</p>
                  </div>
                ) : null}

                <div className="flex gap-2">
                  {selected.status === "pending" && serviceChannel === "drive_through" ? (
                    <>
                      <Button
                        className="flex-1 bg-[#f05a28] text-white"
                        disabled={updatingId === selected.id}
                        onClick={() => void handleDriveThroughAction(selected, "accept")}
                      >
                        Accept
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 text-destructive"
                        disabled={updatingId === selected.id}
                        onClick={() => void handleDriveThroughAction(selected, "reject")}
                      >
                        Reject
                      </Button>
                    </>
                  ) : selected.status === "pending" ? (
                    <>
                      <Button
                        className="flex-1 bg-[#f05a28] text-white"
                        disabled={updatingId === selected.id}
                        onClick={() =>
                          void handleStatus(
                            selected,
                            serviceChannel === "takeaway" ? "accepted" : "confirmed",
                          )
                        }
                      >
                        Accept
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 text-destructive"
                        disabled={updatingId === selected.id}
                        onClick={() =>
                          void handleStatus(selected, "rejected", "Rejected by restaurant")
                        }
                      >
                        Reject
                      </Button>
                    </>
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
=======
                  ) : null}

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
                          <span className="shrink-0">{formatCurrency(item.item_total)}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 border-t pt-2 font-bold text-[#f05a28]">
                      Total {formatCurrency(selected.total_amount)}
                    </p>
                  </div>

                  {selected.delivery_address_text ? (
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="mb-1 flex items-center gap-1 font-medium text-slate-700">
                        <MapPin className="h-3.5 w-3.5 text-[#f05a28]" />
                        Delivery address
                      </p>
                      <p className="text-slate-600">{selected.delivery_address_text}</p>
                    </div>
                  ) : null}

                  <LiveOrderActionBar
                    order={selected}
                    updatingId={updatingId}
                    defaultPrepMinutes={defaultPrepMinutes}
                    prepByOrder={prepByOrder}
                    onPrepChange={(orderId, minutes) =>
                      setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }))
                    }
                    onStatus={handleStatus}
                  />
>>>>>>> cfd031eb245494aa819646eebecf8cc5fede0365
                </div>
              </>
            );
          })() : null}
        </SheetContent>
      </Sheet>
    </OwnerPanelLayout>
  );
};

export default OwnerLiveOrders;
