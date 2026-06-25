import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { BellRing, Clock, Loader2, MapPin } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { deliveryOrdersApi } from "@/services/deliveryOrdersApi";
import { driveThroughApi } from "@/services/driveThroughApi";
import { kdsApi } from "@/services/kdsApi";
import { liveOrdersApi } from "@/services/liveOrdersApi";
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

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
  const [viewMode, setViewMode] = useState<KdsViewMode>(readStoredViewMode);
  const [tableStatusFilter, setTableStatusFilter] = useState<TableStatusFilter>("all");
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
    queries: kdsQueues.map((tab) => ({
      queryKey: ["live-orders", restaurantId, branchId, tab.key],
      queryFn: () => liveOrdersApi.list(restaurantId!, branchId!, { queue: tab.key }),
      enabled,
      refetchInterval: 5_000,
    })),
  });

  const tabData = useMemo(() => {
    const map = {} as Record<KdsQueueKey, TakeawayOrder[]>;
    kdsQueues.forEach((tab, i) => {
      map[tab.key] = queueQueries[i]?.data?.results ?? [];
    });
    return map;
  }, [queueQueries]);

  const isLoading = queueQueries.some((q) => q.isLoading);
  const isError = queueQueries.some((q) => q.isError);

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
    void queryClient.invalidateQueries({ queryKey: ["live-orders", restaurantId, branchId] });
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
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-4 gap-1.5 md:hidden">
          {kdsQueues.map((tab) => {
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
