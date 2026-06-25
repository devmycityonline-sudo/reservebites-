import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, isPast } from "date-fns";
import { motion } from "framer-motion";
import {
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

import { AppPageTransition, RestaurantPanelLayout } from "@/components/panel/AppPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StaffBranchBlockingView } from "@/components/staff/StaffBranchGate";
import { useStaffBranchIds } from "@/hooks/useStaffBranchContext";
import { useStaffPanelProps } from "@/hooks/useStaffPanelProps";
import { cn } from "@/lib/utils";
import { kdsApi } from "@/services/kdsApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";
import { printOrderReceipt } from "@/utils/printReceipt";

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
  { key: "pending", title: "Pending", hint: "Awaiting acceptance", tone: "bg-slate-50 text-slate-700 border-slate-100", nextStatus: "accepted", actionLabel: "Accept" },
  { key: "accepted", title: "Accepted", hint: "Ready to start prep", tone: "bg-sky-50 text-sky-700 border-sky-100", nextStatus: "preparing", actionLabel: "Start Prep" },
  { key: "preparing", title: "Preparing", hint: "Kitchen is working on it", tone: "bg-orange-50 text-orange-700 border-orange-100", nextStatus: "ready", actionLabel: "Mark Ready" },
  { key: "ready", title: "Ready", hint: "Serve to table", tone: "bg-emerald-50 text-emerald-700 border-emerald-100", nextStatus: "completed", actionLabel: "Mark Served" },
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
    oscillator.frequency.value = 660;
    gain.gain.value = 0.03;
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.18);
  } catch {
    // ignore
  }
};

const formatElapsed = (createdAt: string) => formatDistanceToNow(new Date(createdAt), { addSuffix: false });
const isOverdue = (order: TakeawayOrder) => (order.estimated_ready_at ? isPast(new Date(order.estimated_ready_at)) : false);

const RestaurantStaffLiveOrders = () => {
  const panel = useStaffPanelProps("Live Orders / KDS");
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [openOrder, setOpenOrder] = useState<TakeawayOrder | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const seenOrderIdsRef = useRef<Set<number>>(new Set());
  const initialLoadRef = useRef(true);
  const lastPollRef = useRef<string | null>(null);

  const queueQueryKey = ["kds-queue", restaurantId, branchId] as const;

  useEffect(() => {
    lastPollRef.current = null;
  }, [restaurantId, branchId]);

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
    refetchInterval: 15_000,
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
      toast.success(`${newOrders.length} new kiosk dine-in order${newOrders.length > 1 ? "s" : ""}`);
      if (soundOn) playNewOrderChime();
    }
    seenOrderIdsRef.current = currentIds;
  }, [activeOrders, soundOn]);

  const handleAdvance = async (order: TakeawayOrder) => {
    const column = columns.find((c) => c.key === columnKeyForStatus(order.status));
    if (!column?.nextStatus || !restaurantId || !branchId) return;
    setBusyOrderId(order.id);
    try {
      await kdsApi.updateOrderStatus(restaurantId, branchId, order.id, {
        status: column.nextStatus,
        version: order.version,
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
        {!isReady ? (
          <StaffBranchBlockingView context={ctx} />
        ) : (
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">
                  <Sparkles className="h-3.5 w-3.5" /> Kitchen Display
                </p>
                <h1 className="mt-3 text-2xl font-semibold text-slate-900">Live Orders / KDS</h1>
                <p className="mt-1 text-sm text-slate-500">Kiosk dine-in orders for this branch</p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setSoundOn((v) => !v)}>
                  <BellRing className="mr-2 h-4 w-4" />
                  Sound {soundOn ? "On" : "Off"}
                </Button>
                {isFetching ? <Loader2 className="h-4 w-4 animate-spin text-orange-500" /> : null}
              </div>
            </div>
            <div className="relative mt-4 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search token, table, order #..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-2xl pl-9"
              />
            </div>
          </section>

          {isLoading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-4">
              {columns.map((column) => {
                const orders = activeOrders.filter((o) => columnKeyForStatus(o.status) === column.key);
                return (
                  <motion.section
                    key={column.key}
                    layout
                    className="min-h-[480px] rounded-3xl border border-slate-100 bg-white p-3 shadow-lg shadow-slate-200/45"
                  >
                    <div className={cn("flex items-center justify-between rounded-2xl border px-3 py-2", column.tone)}>
                      <div>
                        <p className="text-sm font-semibold">{column.title}</p>
                        <p className="text-[11px] text-current/70">{column.hint}</p>
                      </div>
                      <Badge className="rounded-full border border-white/60 bg-white/75 text-xs text-slate-700">{orders.length}</Badge>
                    </div>
                    <div className="mt-3 space-y-3">
                      {orders.map((order) => (
                        <motion.article
                          key={order.id}
                          layout
                          className="cursor-pointer rounded-2xl border border-slate-100 bg-slate-50 p-3 shadow-sm"
                          onClick={() => setOpenOrder(order)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold text-slate-900">{order.order_number}</p>
                                {order.token_number ? (
                                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                                    #{order.token_number}
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-slate-500">{formatElapsed(order.created_at)} ago</p>
                            </div>
                            {isOverdue(order) ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Overdue</span>
                            ) : null}
                          </div>
                          <div className="mt-2 space-y-1 text-xs text-slate-600">
                            <span className="flex items-center gap-1">
                              <UserRound className="h-3.5 w-3.5 text-orange-500" />
                              {order.kiosk_name || "Kiosk Guest"}
                            </span>
                            {order.table_number ? <span>Table {order.table_number}</span> : null}
                            <span className="flex items-center gap-1">
                              <Timer className="h-3.5 w-3.5 text-orange-500" />
                              {order.estimated_ready_at
                                ? `Ready by ${new Date(order.estimated_ready_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                                : "ETA pending"}
                            </span>
                          </div>
                          <ul className="mt-2 space-y-0.5 text-xs text-slate-700">
                            {order.items.slice(0, 3).map((item) => (
                              <li key={item.id}>{item.quantity}x {item.menu_item_name}</li>
                            ))}
                          </ul>
                          <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                            {column.nextStatus ? (
                              <Button
                                size="sm"
                                className="h-8 rounded-xl bg-orange-500 text-xs text-white hover:bg-orange-600"
                                disabled={busyOrderId === order.id}
                                onClick={() => void handleAdvance(order)}
                              >
                                {column.actionLabel}
                              </Button>
                            ) : null}
                            <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => handlePrint(order)}>
                              <Printer className="mr-1 h-3.5 w-3.5" /> Print
                            </Button>
                          </div>
                        </motion.article>
                      ))}
                    </div>
                  </motion.section>
                );
              })}
            </div>
          )}

          <Sheet open={Boolean(openOrder)} onOpenChange={(open) => !open && setOpenOrder(null)}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              {openOrder ? (
                <>
                  <SheetHeader>
                    <SheetTitle>{openOrder.order_number}</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4 space-y-3 text-sm">
                    {openOrder.token_number ? <p>Token: <strong>#{openOrder.token_number}</strong></p> : null}
                    {openOrder.table_number ? <p>Table: <strong>{openOrder.table_number}</strong></p> : null}
                    <ul className="space-y-2">
                      {openOrder.items.map((item) => (
                        <li key={item.id} className="flex justify-between">
                          <span>{item.quantity}x {item.menu_item_name}</span>
                          <span>{item.item_total}</span>
                        </li>
                      ))}
                    </ul>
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
