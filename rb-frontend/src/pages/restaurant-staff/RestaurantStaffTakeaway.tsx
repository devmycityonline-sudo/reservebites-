import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, isPast } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BellRing,
  Loader2,
  Printer,
  Search,
  Timer,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import StaffDriveThroughPanel from "@/components/staff/StaffDriveThroughPanel";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";
import { cn } from "@/lib/utils";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { invalidateLiveOrderCaches } from "@/lib/liveOrderCache";
import { takeawayApi } from "@/services/takeawayApi";
import {
  getTakeawayQueueAction,
  getTakeawayCustomerLabel,
  getTakeawayOrderSourceBadge,
  TAKEAWAY_QUEUE_COLUMNS,
  takeawayColumnKeyForStatus,
  type TakeawayQueueColumn,
} from "@/lib/takeawayQueue";
import type { TakeawayOrder } from "@/types/order";
import { printOrderReceipt } from "@/utils/printReceipt";

const columns = TAKEAWAY_QUEUE_COLUMNS;
const columnKeyForStatus = takeawayColumnKeyForStatus;
type QueueColumn = TakeawayQueueColumn;

const playNewOrderChime = () => {
  try {
    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.frequency.value = 880;
    gain.gain.value = 0.03;
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.15);
  } catch {
    // Audio may be blocked until user gesture
  }
};

const formatElapsed = (createdAt: string) =>
  formatDistanceToNow(new Date(createdAt), { addSuffix: false });

const isOverdue = (order: TakeawayOrder) =>
  order.estimated_ready_at ? isPast(new Date(order.estimated_ready_at)) : false;

const printKitchenTicket = (order: TakeawayOrder) => {
  const badge = getTakeawayOrderSourceBadge(order);
  printOrderReceipt(order, { subtitle: badge?.label ?? "Takeaway" });
};

const KdsColumn = ({
  column,
  count,
  children,
}: {
  column: QueueColumn;
  count: number;
  children: React.ReactNode;
}) => (
  <motion.section
    layout
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25 }}
    className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm"
  >
    <div className={cn("flex shrink-0 items-center justify-between border-b px-3 py-2", column.tone)}>
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-tight">{column.title}</p>
        <p className="truncate text-[11px] text-current/70">{column.hint}</p>
      </div>
      <Badge className="shrink-0 rounded-full border border-white/60 bg-white/80 text-xs text-slate-700">
        {count}
      </Badge>
    </div>
    <div className="flex-1 space-y-1.5 overflow-y-auto p-2">{children}</div>
  </motion.section>
);

const OrderCard = ({
  order,
  column,
  prepState,
  onSelectPrepPreset,
  onSelectPrepCustom,
  onPrepCustomChange,
  onAdvance,
  onReject,
  onCancel,
  onPrint,
  onOpen,
  busy,
}: {
  order: TakeawayOrder;
  column: QueueColumn;
  prepState: OrderAcceptPrepState;
  onSelectPrepPreset: (orderId: number, minutes: number) => void;
  onSelectPrepCustom: (orderId: number) => void;
  onPrepCustomChange: (orderId: number, value: string) => void;
  onAdvance: (order: TakeawayOrder) => void;
  onReject: (order: TakeawayOrder) => void;
  onCancel: (order: TakeawayOrder) => void;
  onPrint: (order: TakeawayOrder) => void;
  onOpen: (order: TakeawayOrder) => void;
  busy: boolean;
}) => {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isPending = column.key === "pending";
  const prepMinutes = isPending ? resolveAcceptPrepMinutes(order.id, prepState) : null;
  const overdue = isOverdue(order);
  const sourceBadge = getTakeawayOrderSourceBadge(order);
  const customerLabel = getTakeawayCustomerLabel(order);
  const itemSummary =
    order.items.length === 0
      ? "No items"
      : order.items.length === 1
        ? `${order.items[0].quantity}x ${order.items[0].menu_item_name}`
        : `${order.items.reduce((sum, item) => sum + item.quantity, 0)} items`;

  const showDetails = pinned || hovered;

  return (
    <motion.article
      layout
      className={cn(
        "rounded-xl border bg-white transition-shadow",
        showDetails
          ? "border-orange-200 shadow-md shadow-orange-100/50"
          : "border-slate-100 hover:border-slate-200 hover:shadow-sm",
        overdue && "border-amber-200",
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className="flex w-full items-start gap-2 px-2.5 py-2 text-left"
        onClick={() => setPinned((v) => !v)}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-slate-900">{customerLabel}</p>
            {overdue ? (
              <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                Late
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            <span className="font-medium text-slate-700">{order.order_number}</span>
            <span className="mx-1 text-slate-300">·</span>
            {itemSummary}
          </p>
        </div>
        {sourceBadge ? (
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
              sourceBadge.className,
            )}
          >
            {sourceBadge.label}
          </span>
        ) : null}
      </button>

      <AnimatePresence initial={false}>
        {showDetails ? (
          <motion.div
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 border-t border-slate-100 px-2.5 pb-2.5 pt-2">
              <div className="space-y-1 text-[11px] text-slate-600">
                <p className="inline-flex items-center gap-1">
                  <Timer className="h-3 w-3 text-orange-500" />
                  {formatElapsed(order.created_at)} ago
                  {order.estimated_ready_at
                    ? ` · Ready ${new Date(order.estimated_ready_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                </p>
                {order.order_source !== "kiosk" &&
                order.order_source !== "pos" &&
                order.customer_phone ? (
                  <p className="inline-flex items-center gap-1">
                    <UserRound className="h-3 w-3 text-orange-500" />
                    {order.customer_phone}
                  </p>
                ) : null}
              </div>

              <ul className="space-y-0.5 text-xs text-slate-700">
                {order.items.slice(0, 4).map((item) => (
                  <li key={item.id} className="truncate">
                    {item.quantity}x {item.menu_item_name}
                  </li>
                ))}
                {order.items.length > 4 ? (
                  <li className="text-slate-400">+{order.items.length - 4} more</li>
                ) : null}
              </ul>

              <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
                {isPending ? (
                  <OrderAcceptPrepSelector
                    orderId={order.id}
                    state={prepState}
                    onSelectPreset={onSelectPrepPreset}
                    onSelectCustom={onSelectPrepCustom}
                    onCustomChange={onPrepCustomChange}
                  />
                ) : null}
                <div className="flex flex-wrap gap-1.5">
                  {column.key === "pending" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-lg border-red-100 px-2 text-[11px] text-red-700 hover:bg-red-50"
                      disabled={busy}
                      onClick={() => onReject(order)}
                    >
                      Reject
                    </Button>
                  ) : null}
                  {column.nextStatus ? (
                    <Button
                      size="sm"
                      className="h-7 rounded-lg bg-orange-500 px-2 text-[11px] text-white hover:bg-orange-600"
                      disabled={busy || (isPending && !prepMinutes)}
                      onClick={() => onAdvance(order)}
                    >
                      {column.actionLabel}
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-lg border-orange-100 px-2 text-[11px] hover:bg-orange-50"
                    onClick={() => onPrint(order)}
                  >
                    <Printer className="mr-1 h-3 w-3" /> Print
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-lg border-red-100 px-2 text-[11px] text-red-700 hover:bg-red-50"
                    disabled={busy}
                    onClick={() => onCancel(order)}
                  >
                    <XCircle className="mr-1 h-3 w-3" /> Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-lg px-2 text-[11px] text-slate-500 hover:text-orange-600"
                    onClick={() => onOpen(order)}
                  >
                    Full details
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.article>
  );
};

const RestaurantStaffTakeaway = () => {
  const panel = useStaffPanelProps("Takeaway & Drive");
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const [activeTab, setActiveTab] = useState<"takeaway" | "drive">("takeaway");
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useRegisterPanelPageSearch({
    placeholder: "Search order #, name, or phone…",
    value: search,
    onChange: setSearch,
  });

  const [openOrder, setOpenOrder] = useState<TakeawayOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TakeawayOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState<TakeawayOrder | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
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

  const queueQueryKey = ["takeaway-queue", restaurantId, branchId] as const;

  useEffect(() => {
    lastPollRef.current = null;
  }, [restaurantId, branchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data: queueOrders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: queueQueryKey,
    queryFn: async () => {
      if (!restaurantId || !branchId) return [];
      const since = lastPollRef.current ?? undefined;
      const rows = await takeawayApi.getQueue(restaurantId, branchId, since);
      lastPollRef.current = new Date().toISOString();

      if (since) {
        const previous = queryClient.getQueryData<TakeawayOrder[]>(queueQueryKey) ?? [];
        const map = new Map(previous.map((order) => [order.id, order]));
        rows.forEach((order) => map.set(order.id, order));
        return Array.from(map.values()).filter(
          (order) => order.service_type === "takeaway" && columnKeyForStatus(order.status) !== null,
        );
      }

      return rows;
    },
    enabled: isReady && Boolean(restaurantId && branchId),
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: 15_000,
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refetch();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refetch]);

  const activeOrders = useMemo(() => {
    const term = debouncedSearch.toLowerCase();
    return queueOrders.filter((order) => {
      if (order.service_type !== "takeaway") return false;
      if (!columnKeyForStatus(order.status)) return false;
      if (!term) return true;
      const customerLabel = getTakeawayCustomerLabel(order);
      const itemHit = order.items.some(
        (item) =>
          item.menu_item_name.toLowerCase().includes(term) ||
          (item.variant_name ?? "").toLowerCase().includes(term),
      );
      return (
        order.order_number.toLowerCase().includes(term) ||
        customerLabel.toLowerCase().includes(term) ||
        (order.customer_phone ?? "").includes(term) ||
        itemHit
      );
    });
  }, [queueOrders, debouncedSearch]);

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
      toast.success(`${newOrders.length} new takeaway order${newOrders.length > 1 ? "s" : ""}`);
      if (soundOn) playNewOrderChime();
    }
    seenOrderIdsRef.current = currentIds;
  }, [activeOrders, soundOn]);

  const refreshOrder = useCallback(
    async (orderId: number) => {
      if (!restaurantId || !branchId) return null;
      return takeawayApi.getOrderDetail(restaurantId, branchId, orderId);
    },
    [restaurantId, branchId],
  );

  const handleAdvance = async (order: TakeawayOrder) => {
    const action = getTakeawayQueueAction(order.status);
    if (!action || !restaurantId || !branchId) return;

    const isAccept = action.nextStatus === "accepted";
    const prepMinutes = isAccept ? resolveAcceptPrepMinutes(order.id, prepState) : null;
    if (isAccept && !prepMinutes) {
      toast.error("Select a prep time before accepting");
      return;
    }

    setBusyOrderId(order.id);
    const previous = queryClient.getQueryData<TakeawayOrder[]>(queueQueryKey) ?? [];
    queryClient.setQueryData<TakeawayOrder[]>(queueQueryKey, (current = []) =>
      current.map((row) =>
        row.id === order.id ? { ...row, status: action.nextStatus, version: row.version + 1 } : row,
      ),
    );
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: action.nextStatus,
        version: order.version,
        ...(prepMinutes ? { prep_minutes: prepMinutes } : {}),
      });
      lastPollRef.current = null;
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
      await refetch();
      if (openOrder?.id === order.id) {
        const fresh = await refreshOrder(order.id);
        if (fresh) setOpenOrder(fresh);
      }
    } catch (err) {
      queryClient.setQueryData(queueQueryKey, previous);
      const message = err instanceof Error ? err.message : "Failed to update order";
      toast.error(message);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || !rejectReason.trim() || !restaurantId || !branchId) return;
    setBusyOrderId(rejectTarget.id);
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, rejectTarget.id, {
        status: "rejected",
        version: rejectTarget.version,
        rejection_reason: rejectReason.trim(),
      });
      queryClient.setQueryData<TakeawayOrder[]>(queueQueryKey, (current = []) =>
        current.filter((row) => row.id !== rejectTarget.id),
      );
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
      setRejectTarget(null);
      setRejectReason("");
      toast.success("Order rejected");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to reject order";
      toast.error(message);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget || !cancelReason.trim() || !restaurantId || !branchId) {
      toast.error("Please provide a cancellation reason");
      return;
    }
    setBusyOrderId(cancelTarget.id);
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, cancelTarget.id, {
        status: "cancelled",
        version: cancelTarget.version,
        cancelled_reason: cancelReason.trim(),
      });
      queryClient.setQueryData<TakeawayOrder[]>(queueQueryKey, (current = []) =>
        current.filter((row) => row.id !== cancelTarget.id),
      );
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
      toast.success("Order cancelled");
      setCancelTarget(null);
      setCancelReason("");
      setOpenOrder(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Cancel failed";
      toast.error(message);
    } finally {
      setBusyOrderId(null);
    }
  };

  const overdueCount = activeOrders.filter(isOverdue).length;

  if (!isReady) {
    return (
      <RestaurantPanelLayout {...panel}>
        <AppPageTransition>
          <StaffBranchBlockingView context={ctx} />
        </AppPageTransition>
      </RestaurantPanelLayout>
    );
  }

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <div className="space-y-3">
          <section className="rounded-2xl border border-orange-100/70 bg-white px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-semibold text-slate-900">Takeaway & Drive</h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeTab === "takeaway"
                    ? "Live pickup queue · refreshes every 15s"
                    : "Manage vehicles in the drive-through lane."}
                </p>
              </div>
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    activeTab === "takeaway" ? "bg-white text-orange-600 shadow-sm" : "text-slate-600",
                  )}
                  onClick={() => setActiveTab("takeaway")}
                >
                  Takeaway
                </button>
                <button
                  type="button"
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    activeTab === "drive" ? "bg-white text-orange-600 shadow-sm" : "text-slate-600",
                  )}
                  onClick={() => setActiveTab("drive")}
                >
                  Drive-through
                </button>
              </div>
            </div>
          </section>

          {activeTab === "drive" ? (
            <StaffDriveThroughPanel restaurantId={restaurantId} branchId={branchId} />
          ) : (
          <>
          <section className="rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "rounded-xl border px-2.5 py-1.5 text-xs font-semibold",
                    overdueCount ? "border-amber-200 bg-amber-50 text-amber-700" : "border-emerald-200 bg-emerald-50 text-emerald-700",
                  )}
                >
                  {overdueCount ? `${overdueCount} overdue` : "All on time"}
                </div>
                <Button variant="outline" size="sm" className="h-8 rounded-xl" onClick={() => setSoundOn((v) => !v)}>
                  <BellRing className="mr-1.5 h-3.5 w-3.5" /> {soundOn ? "Sound On" : "Sound Off"}
                </Button>
              </div>
              <div className="relative w-full max-w-sm sm:w-auto sm:flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search order #, name, or phone"
                  className="h-8 rounded-xl pl-8 text-sm"
                />
              </div>
            </div>
          </section>

          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading queue...
            </div>
          ) : (
            <div className="grid min-h-[calc(100vh-16rem)] grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {columns.map((column, colIdx) => {
                const items = activeOrders.filter((order) => columnKeyForStatus(order.status) === column.key);
                return (
                  <motion.div
                    key={column.key}
                    className="min-h-[280px]"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: colIdx * 0.04 }}
                  >
                    <KdsColumn column={column} count={items.length}>
                      <AnimatePresence>
                        {items.map((order) => (
                          <motion.div
                            key={order.id}
                            layout
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                          >
                            <OrderCard
                              order={order}
                              column={column}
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
                              onAdvance={handleAdvance}
                              onReject={setRejectTarget}
                              onCancel={setCancelTarget}
                              onPrint={printKitchenTicket}
                              onOpen={setOpenOrder}
                              busy={busyOrderId === order.id}
                            />
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {items.length === 0 ? (
                        <p className="px-1 py-6 text-center text-[11px] text-slate-400">No orders</p>
                      ) : null}
                    </KdsColumn>
                  </motion.div>
                );
              })}
            </div>
          )}

          {isFetching && !isLoading ? (
            <p className="text-center text-xs text-slate-400">Refreshing queue…</p>
          ) : null}

        <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && setOpenOrder(null)}>
          <SheetContent side="right" className="w-full max-w-[520px] border-l border-orange-100 bg-white/95 p-0 sm:max-w-[520px]">
            {openOrder ? (
              <div className="flex h-full flex-col">
                <SheetHeader className="border-b border-orange-100 px-5 py-4">
                  <SheetTitle className="text-xl text-slate-900">{openOrder.order_number}</SheetTitle>
                  <p className="text-sm text-slate-500">
                    {openOrder.customer_name}
                    {openOrder.customer_phone ? ` • ${openOrder.customer_phone}` : ""}
                  </p>
                </SheetHeader>
                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                  <div className="rounded-2xl border border-slate-100 bg-white p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-400">Items</p>
                    <ul className="mt-2 space-y-2 text-sm text-slate-700">
                      {openOrder.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-3">
                          <span>
                            {item.quantity}x {item.menu_item_name}
                            {item.variant_name ? ` (${item.variant_name})` : ""}
                          </span>
                          <span className="font-medium">{formatMoneyAmount(item.item_total)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {openOrder.special_instructions ? (
                    <div className="rounded-2xl border border-slate-100 bg-white p-3 text-sm text-slate-600">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Instructions</p>
                      <p className="mt-1">{openOrder.special_instructions}</p>
                    </div>
                  ) : null}
                  <Button variant="outline" className="w-full rounded-xl" onClick={() => printKitchenTicket(openOrder)}>
                    <Printer className="mr-2 h-4 w-4" /> Print ticket
                  </Button>
                </div>
              </div>
            ) : null}
          </SheetContent>
        </Sheet>

        <Sheet open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
          <SheetContent side="bottom" className="rounded-t-3xl">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2 text-red-700">
                <AlertCircle className="h-5 w-5" /> Reject {rejectTarget?.order_number}
              </SheetTitle>
            </SheetHeader>
            <div className="mt-4 space-y-3 px-1 pb-6">
              <Input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Rejection reason (required)"
              />
              <Button
                variant="destructive"
                className="w-full rounded-xl"
                disabled={!rejectReason.trim() || busyOrderId === rejectTarget?.id}
                onClick={() => void handleReject()}
              >
                Confirm rejection
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        <Sheet open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
          <SheetContent side="bottom" className="rounded-t-3xl">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2 text-red-700">
                <AlertCircle className="h-5 w-5" /> Cancel {cancelTarget?.order_number}
              </SheetTitle>
            </SheetHeader>
            <div className="mt-4 space-y-3 px-1 pb-6">
              <Input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (required)"
              />
              <Button
                variant="destructive"
                className="w-full rounded-xl"
                disabled={!cancelReason.trim() || busyOrderId === cancelTarget?.id}
                onClick={() => void handleCancel()}
              >
                Confirm cancellation
              </Button>
            </div>
          </SheetContent>
        </Sheet>
          </>
          )}
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTakeaway;
