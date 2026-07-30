import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  CarFront,
  Clock,
  Loader2,
  MapPin,
  Settings2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import { cn } from "@/lib/utils";
import { useBranchContext } from "@/hooks/useBranchContext";
import { invalidateLiveOrderCaches } from "@/lib/liveOrderCache";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { driveThroughApi } from "@/services/driveThroughApi";
import type { TakeawayOrder } from "@/types/order";

const VEHICLE_ICONS: Record<string, string> = {
  hatchback: "🚗",
  sedan: "🚙",
  suv: "🚐",
  bike: "🏍️",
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

const formatVehicle = (order: TakeawayOrder) => {
  const type = (order.customer_vehicle_type || "sedan").toLowerCase();
  const icon = VEHICLE_ICONS[type] ?? "🚗";
  const color = order.customer_vehicle_color || "";
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const number = order.customer_vehicle_number || "—";
  return `${icon} ${[color, label].filter(Boolean).join(" ")} — ${number}`;
};

const itemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}× ${item.menu_item_name}`).join(", ");

const readyTimeLabel = (order: TakeawayOrder) => {
  const readyAt = order.estimated_ready_at || order.estimated_ready_time;
  if (readyAt) return `Ready by ${format(new Date(readyAt), "h:mm a")}`;
  if (order.scheduled_pickup_time) {
    return `Requested ${format(new Date(order.scheduled_pickup_time), "h:mm a")}`;
  }
  if (order.status === "pending") return "Set prep time when accepting";
  return null;
};

const queueBadge = (order: TakeawayOrder) => {
  const qs = order.queue_status || "waiting";
  if (qs === "at_window") return { label: "At window", tone: "green" as const };
  if (qs === "ready") return { label: "Ready", tone: "amber" as const };
  if (qs === "preparing") return { label: "Preparing", tone: "blue" as const };
  if (order.status === "pending") return { label: "New", tone: "red" as const };
  return { label: "In queue", tone: "slate" as const };
};

const OwnerDriveThroughQueue = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [soundOn, setSoundOn] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<TakeawayOrder | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actingId, setActingId] = useState<number | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [customPrepByOrder, setCustomPrepByOrder] = useState<Record<number, string>>({});
  const [showCustomPrepByOrder, setShowCustomPrepByOrder] = useState<Record<number, boolean>>({});
  const prevPendingIds = useRef<Set<number>>(new Set());

  const prepState = useMemo<OrderAcceptPrepState>(
    () => ({ prepByOrder, customPrepByOrder, showCustomPrepByOrder }),
    [prepByOrder, customPrepByOrder, showCustomPrepByOrder],
  );

  const queueQuery = useQuery({
    queryKey: ["owner-drive-through-queue", restaurantId, branchId],
    queryFn: () => driveThroughApi.getOwnerQueue(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: OWNER_POLL.LIVE_ORDERS_MS,
  });

  const orders = useMemo(() => {
    const rows = queueQuery.data ?? [];
    return [...rows].sort((a, b) => (a.queue_position ?? 999) - (b.queue_position ?? 999));
  }, [queueQuery.data]);

  const stats = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let atWindow = 0;
    for (const o of orders) {
      const qs = o.queue_status || "";
      if (o.status === "pending") pending++;
      else if (qs === "at_window") atWindow++;
      else if (qs === "ready") ready++;
      else if (o.status === "preparing" || qs === "preparing") preparing++;
    }
    return { pending, preparing, ready, atWindow, total: orders.length };
  }, [orders]);

  useEffect(() => {
    if (!soundOn) return;
    const pendingIds = new Set(orders.filter((o) => o.status === "pending").map((o) => o.id));
    for (const id of pendingIds) {
      if (!prevPendingIds.current.has(id)) {
        playChime();
        break;
      }
    }
    prevPendingIds.current = pendingIds;
  }, [orders, soundOn]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["owner-drive-through-queue"] });
    invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
  };

  const actionMutation = useMutation({
    mutationFn: ({
      orderId,
      action,
      rejection_reason,
      prep_minutes,
    }: {
      orderId: number;
      action: string;
      rejection_reason?: string;
      prep_minutes?: number;
    }) => driveThroughApi.queueAction(restaurantId!, branchId!, orderId, action, { rejection_reason, prep_minutes }),
    onSuccess: () => invalidate(),
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setActingId(null),
  });

  const runAction = (order: TakeawayOrder, action: string, prep_minutes?: number) => {
    setActingId(order.id);
    actionMutation.mutate({ orderId: order.id, action, prep_minutes });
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

  const renderAcceptSection = (order: TakeawayOrder) => {
    const busy = actingId === order.id;
    const prepMinutes = resolveAcceptPrepMinutes(order.id, prepState);

    return (
      <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/40 p-3">
        <OrderAcceptPrepSelector orderId={order.id} state={prepState} {...prepSelectorHandlers} />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="rounded-xl bg-orange-500 hover:bg-orange-600"
            disabled={busy || !prepMinutes}
            onClick={() => {
              if (!prepMinutes) return;
              runAction(order, "accept", prepMinutes);
            }}
          >
            {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
            Accept order
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl border-red-200 text-red-600 hover:bg-red-50"
            disabled={busy}
            onClick={() => setRejectTarget(order)}
          >
            Reject
          </Button>
        </div>
      </div>
    );
  };

  const renderActions = (order: TakeawayOrder) => {
    const qs = order.queue_status || "waiting";
    const busy = actingId === order.id;

    if (order.status === "pending") return renderAcceptSection(order);

    if (order.status === "confirmed" || order.status === "accepted") {
      return (
        <Button
          size="sm"
          className="rounded-xl bg-orange-500 hover:bg-orange-600"
          disabled={busy}
          onClick={() => runAction(order, "preparing")}
        >
          Start preparing
        </Button>
      );
    }

    if (order.status === "preparing" || qs === "preparing") {
      return (
        <Button
          size="sm"
          className="rounded-xl bg-emerald-600 hover:bg-emerald-700"
          disabled={busy}
          onClick={() => runAction(order, "ready")}
        >
          Mark ready
        </Button>
      );
    }

    if (qs === "ready") {
      return (
        <Button
          size="sm"
          className="rounded-xl bg-violet-600 hover:bg-violet-700"
          disabled={busy}
          onClick={() => runAction(order, "at_window")}
        >
          Call to window
        </Button>
      );
    }

    if (qs === "at_window") {
      return (
        <Button
          size="sm"
          className="rounded-xl bg-slate-800 hover:bg-slate-900"
          disabled={busy}
          onClick={() => runAction(order, "collected")}
        >
          Mark collected
        </Button>
      );
    }

    return null;
  };

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a branch to view the drive-through queue.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        {/* Header */}
        <section className="rounded-2xl border border-orange-100/70 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-orange-600">
                <Sparkles className="h-3 w-3" />
                Live queue
              </p>
              <h1 className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
                <CarFront className="h-7 w-7 text-orange-500" />
                Drive-through queue
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Auto-refreshes every 10 seconds · manage lane flow
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={() => setSoundOn((v) => !v)}
              >
                {soundOn ? <Volume2 className="mr-1.5 h-4 w-4" /> : <VolumeX className="mr-1.5 h-4 w-4" />}
                {soundOn ? "Sound on" : "Sound off"}
              </Button>
              <Link to="/restaurant-panel/drive-through/settings">
                <Button variant="outline" size="sm" className="rounded-xl">
                  <Settings2 className="mr-1.5 h-4 w-4" />
                  Settings
                </Button>
              </Link>
              <Link to="/restaurant-panel/pickup">
                <Button variant="outline" size="sm" className="rounded-xl">
                  All orders
                </Button>
              </Link>
            </div>
          </div>

          {/* Live stats */}
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              { label: "In queue", value: stats.total, className: "bg-slate-50 text-slate-700" },
              { label: "New", value: stats.pending, className: "bg-red-50 text-red-700" },
              { label: "Preparing", value: stats.preparing, className: "bg-sky-50 text-sky-700" },
              { label: "Ready", value: stats.ready, className: "bg-amber-50 text-amber-700" },
              { label: "At window", value: stats.atWindow, className: "bg-emerald-50 text-emerald-700" },
            ].map((s) => (
              <div key={s.label} className={cn("rounded-xl px-3 py-2.5 text-center", s.className)}>
                <p className="text-xl font-bold">{s.value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        {queueQuery.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
            <CarFront className="mb-3 h-12 w-12 text-slate-300" />
            <p className="font-semibold text-slate-800">No active drive-through orders</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              New orders appear here when customers place drive-through orders.
            </p>
            <Link to="/restaurant-panel/pickup" className="mt-4">
              <Button variant="outline" className="rounded-xl">
                View takeaway orders
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {orders.map((order) => {
              const badge = queueBadge(order);
              const isAtWindow = order.queue_status === "at_window";
              const isNew = order.status === "pending";

              return (
                <article
                  key={order.id}
                  className={cn(
                    "overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:shadow-md",
                    isAtWindow && "ring-2 ring-emerald-400 ring-offset-2",
                    isNew && "border-l-4 border-l-red-400",
                  )}
                >
                  {/* Card header */}
                  <div
                    className={cn(
                      "flex items-center justify-between px-4 py-3",
                      isAtWindow
                        ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white"
                        : isNew
                          ? "bg-gradient-to-r from-red-50 to-orange-50"
                          : "bg-slate-50",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-xl text-lg font-extrabold",
                          isAtWindow
                            ? "bg-white/20 text-white"
                            : "bg-white text-orange-600 shadow-sm",
                        )}
                      >
                        #{order.queue_position ?? "—"}
                      </span>
                      <div>
                        <p
                          className={cn(
                            "font-mono text-sm font-bold",
                            isAtWindow ? "text-white" : "text-slate-900",
                          )}
                        >
                          {order.order_number}
                        </p>
                        {!isAtWindow ? (
                          <StatusPill label={badge.label} tone={badge.tone} />
                        ) : (
                          <p className="text-xs font-semibold text-emerald-100">Customer at window</p>
                        )}
                      </div>
                    </div>
                    {order.arrived ? (
                      <Badge className={cn(isAtWindow ? "bg-white/20 text-white hover:bg-white/20" : "bg-emerald-600")}>
                        <MapPin className="mr-1 h-3 w-3" />
                        Arrived
                      </Badge>
                    ) : null}
                  </div>

                  {/* Card body */}
                  <div className="space-y-2 p-4">
                    <p className="text-base font-semibold text-slate-900">{formatVehicle(order)}</p>
                    {readyTimeLabel(order) ? (
                      <p className="flex items-center gap-1.5 text-sm font-medium text-orange-600">
                        <Clock className="h-3.5 w-3.5" />
                        {readyTimeLabel(order)}
                      </p>
                    ) : null}
                    <p className="text-sm text-slate-600">{itemsSummary(order)}</p>
                    <p className="text-sm font-bold text-slate-900">
                      ₹{parseFloat(order.total_amount).toFixed(0)}
                    </p>
                    <div className="pt-1">{renderActions(order)}</div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Reject order?</AlertDialogTitle>
            <AlertDialogDescription>
              Order {rejectTarget?.order_number} will be removed from the queue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
            <Label>Reason</Label>
            <Input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Kitchen closed"
              className="mt-1 rounded-xl"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (!rejectTarget || !rejectReason.trim()) {
                  toast.error("Rejection reason is required");
                  return;
                }
                setActingId(rejectTarget.id);
                actionMutation.mutate({
                  orderId: rejectTarget.id,
                  action: "reject",
                  rejection_reason: rejectReason.trim(),
                });
                setRejectTarget(null);
                setRejectReason("");
              }}
            >
              Reject order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </OwnerPanelLayout>
  );
};

export default OwnerDriveThroughQueue;
