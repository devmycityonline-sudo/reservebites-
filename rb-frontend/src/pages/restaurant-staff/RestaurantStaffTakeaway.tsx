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
  Sparkles,
  Timer,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { AppPageTransition, defaultStaffPermissions, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBranchContext } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import { takeawayApi } from "@/services/takeawayApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

type QueueColumnKey = "pending" | "accepted" | "preparing" | "ready";

type QueueColumn = {
  key: QueueColumnKey;
  title: string;
  hint: string;
  tone: string;
  nextStatus?: TakeawayOrderStatus;
  actionLabel?: string;
};

const columns: QueueColumn[] = [
  {
    key: "pending",
    title: "Pending",
    hint: "Awaiting acceptance",
    tone: "bg-slate-50 text-slate-700 border-slate-100",
    nextStatus: "accepted",
    actionLabel: "Accept",
  },
  {
    key: "accepted",
    title: "Accepted",
    hint: "Ready to start prep",
    tone: "bg-sky-50 text-sky-700 border-sky-100",
    nextStatus: "preparing",
    actionLabel: "Start Prep",
  },
  {
    key: "preparing",
    title: "Preparing",
    hint: "Kitchen is working on it",
    tone: "bg-orange-50 text-orange-700 border-orange-100",
    nextStatus: "ready",
    actionLabel: "Mark Ready",
  },
  {
    key: "ready",
    title: "Ready",
    hint: "Waiting for guest pickup",
    tone: "bg-emerald-50 text-emerald-700 border-emerald-100",
    nextStatus: "picked_up",
    actionLabel: "Picked Up",
  },
];

const columnKeyForStatus = (status: TakeawayOrderStatus): QueueColumnKey | null => {
  if (status === "pending") return "pending";
  if (status === "accepted" || status === "confirmed") return "accepted";
  if (status === "preparing") return "preparing";
  if (status === "ready" || status === "ready_for_pickup") return "ready";
  return null;
};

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
  const lines = order.items
    .map(
      (item) =>
        `<tr><td>${item.quantity}x</td><td>${item.menu_item_name}${item.variant_name ? ` (${item.variant_name})` : ""}</td><td>${item.item_total}</td></tr>`,
    )
    .join("");

  const html = `
    <html><head><title>Ticket ${order.order_number}</title>
    <style>
      body { font-family: monospace; padding: 16px; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      table { width: 100%; border-collapse: collapse; margin-top: 12px; }
      td { padding: 4px 0; vertical-align: top; }
    </style></head><body>
      <h1>${order.order_number}</h1>
      <p>${order.customer_name}${order.customer_phone ? ` • ${order.customer_phone}` : ""}</p>
      <p>Placed: ${new Date(order.created_at).toLocaleString()}</p>
      ${order.special_instructions ? `<p><strong>Note:</strong> ${order.special_instructions}</p>` : ""}
      <table>${lines}</table>
      <p><strong>Total:</strong> ${order.total_amount}</p>
      <!-- TODO: hook real kitchen printer integration here -->
    </body></html>`;

  const win = window.open("", "_blank", "width=400,height=600");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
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
    className="min-h-[520px] overflow-hidden rounded-3xl border border-slate-100 bg-white p-3 shadow-lg shadow-slate-200/45"
  >
    <div className={cn("flex items-center justify-between rounded-2xl border px-3 py-2", column.tone)}>
      <div>
        <p className="text-sm font-semibold">{column.title}</p>
        <p className="text-[11px] text-current/70">{column.hint}</p>
      </div>
      <Badge className="rounded-full border border-white/60 bg-white/75 text-xs text-slate-700">{count}</Badge>
    </div>
    <div className="mt-3 space-y-3">{children}</div>
  </motion.section>
);

const OrderCard = ({
  order,
  column,
  onAdvance,
  onReject,
  onCancel,
  onPrint,
  onOpen,
  busy,
}: {
  order: TakeawayOrder;
  column: QueueColumn;
  onAdvance: (order: TakeawayOrder) => void;
  onReject: (order: TakeawayOrder) => void;
  onCancel: (order: TakeawayOrder) => void;
  onPrint: (order: TakeawayOrder) => void;
  onOpen: (order: TakeawayOrder) => void;
  busy: boolean;
}) => {
  const overdue = isOverdue(order);

  return (
    <motion.article
      layout
      whileHover={{ y: -3 }}
      className="cursor-pointer rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm transition-all"
      onClick={() => onOpen(order)}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{order.order_number}</p>
          <p className="text-xs text-slate-500">{formatElapsed(order.created_at)} ago</p>
        </div>
        {overdue ? (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Overdue</span>
        ) : null}
      </div>

      <div className="mt-2 space-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1">
          <UserRound className="h-3.5 w-3.5 text-orange-500" />
          {order.customer_name}
          {order.customer_phone ? ` • ${order.customer_phone}` : ""}
        </span>
        <span className="inline-flex items-center gap-1">
          <Timer className="h-3.5 w-3.5 text-orange-500" />
          {order.estimated_ready_at
            ? `Ready by ${new Date(order.estimated_ready_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : "ETA pending"}
        </span>
      </div>

      <ul className="mt-2 space-y-0.5 text-xs text-slate-700">
        {order.items.slice(0, 3).map((item) => (
          <li key={item.id}>
            {item.quantity}x {item.menu_item_name}
          </li>
        ))}
        {order.items.length > 3 ? <li className="text-slate-400">+{order.items.length - 3} more</li> : null}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
        {column.key === "pending" ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-xl border-red-100 text-xs text-red-700 hover:bg-red-50"
            disabled={busy}
            onClick={() => onReject(order)}
          >
            Reject
          </Button>
        ) : null}
        {column.nextStatus ? (
          <Button
            size="sm"
            className="h-8 rounded-xl bg-orange-500 text-xs text-white hover:bg-orange-600"
            disabled={busy}
            onClick={() => onAdvance(order)}
          >
            {column.actionLabel}
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-xl border-orange-100 text-xs hover:bg-orange-50"
          onClick={() => onPrint(order)}
        >
          <Printer className="mr-1 h-3.5 w-3.5" /> Print ticket
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-xl border-red-100 text-xs text-red-700 hover:bg-red-50"
          disabled={busy}
          onClick={() => onCancel(order)}
        >
          <XCircle className="mr-1 h-3.5 w-3.5" /> Cancel
        </Button>
      </div>
    </motion.article>
  );
};

const RestaurantStaffTakeaway = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [openOrder, setOpenOrder] = useState<TakeawayOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TakeawayOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState<TakeawayOrder | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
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
        return Array.from(map.values()).filter((order) => columnKeyForStatus(order.status) !== null);
      }

      return rows;
    },
    enabled: Boolean(restaurantId && branchId),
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
      if (!columnKeyForStatus(order.status)) return false;
      if (!term) return true;
      return (
        order.order_number.toLowerCase().includes(term) ||
        order.customer_name.toLowerCase().includes(term) ||
        (order.customer_phone ?? "").includes(term)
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
    const column = columns.find((c) => c.key === columnKeyForStatus(order.status));
    if (!column?.nextStatus || !restaurantId || !branchId) return;

    setBusyOrderId(order.id);
    const previous = queryClient.getQueryData<TakeawayOrder[]>(queueQueryKey) ?? [];
    queryClient.setQueryData<TakeawayOrder[]>(queueQueryKey, (current = []) =>
      current.map((row) =>
        row.id === order.id ? { ...row, status: column.nextStatus!, version: row.version + 1 } : row,
      ),
    );
    try {
      await takeawayApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: column.nextStatus,
        version: order.version,
      });
      lastPollRef.current = null;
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

  if (!restaurantId || !branchId) {
    return (
      <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Takeaway & Drive">
        <AppPageTransition>
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
            Your branch could not be resolved. Log out and sign in again, or contact your restaurant owner.
          </div>
        </AppPageTransition>
      </RestaurantPanelLayout>
    );
  }

  return (
    <RestaurantPanelLayout role="restaurant_staff" permissions={defaultStaffPermissions} profileName="Staff" pageTitle="Takeaway & Drive">
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
              <Sparkles className="h-3.5 w-3.5" /> Takeaway Queue
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Takeaway Orders</h1>
                <p className="mt-1 text-sm text-slate-500">Live queue for pickup orders. Refreshes every 15 seconds.</p>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "rounded-2xl border px-3 py-2 text-xs font-semibold",
                    overdueCount ? "border-amber-200 bg-amber-50 text-amber-700" : "border-emerald-200 bg-emerald-50 text-emerald-700",
                  )}
                >
                  {overdueCount ? `${overdueCount} overdue` : "All on time"}
                </div>
                <Button variant="outline" className="rounded-xl" onClick={() => setSoundOn((v) => !v)}>
                  <BellRing className="mr-2 h-4 w-4" /> {soundOn ? "Sound On" : "Sound Off"}
                </Button>
              </div>
            </div>

            <div className="relative mt-4 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, name, or phone"
                className="rounded-xl pl-9"
              />
            </div>
          </section>

          {isLoading ? (
            <div className="flex items-center justify-center py-20 text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading queue...
            </div>
          ) : (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
              {columns.map((column, colIdx) => {
                const items = activeOrders.filter((order) => columnKeyForStatus(order.status) === column.key);
                return (
                  <motion.div
                    key={column.key}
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
                    </KdsColumn>
                  </motion.div>
                );
              })}
            </div>
          )}

          {isFetching && !isLoading ? (
            <p className="text-center text-xs text-slate-400">Refreshing queue…</p>
          ) : null}
        </div>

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
                          <span className="font-medium">{item.item_total}</span>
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
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffTakeaway;
