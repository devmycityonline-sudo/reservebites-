import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CarFront, Loader2, Volume2, VolumeX } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { useBranchContext } from "@/hooks/useBranchContext";
import { OWNER_POLL } from "@/lib/ownerPanelPolling";
import { driveThroughApi } from "@/services/driveThroughApi";
import type { TakeawayOrder } from "@/types/order";

const PREP_PRESETS = [15, 20, 30, 45] as const;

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
    return `Pickup requested ${format(new Date(order.scheduled_pickup_time), "h:mm a")}`;
  }
  if (order.status === "pending") return "Set prep time when you accept";
  return null;
};

const queueBadge = (order: TakeawayOrder) => {
  const qs = order.queue_status || "waiting";
  if (qs === "at_window") return { label: "AT WINDOW", tone: "green" as const };
  if (qs === "ready") return { label: "READY", tone: "amber" as const };
  if (qs === "preparing") return { label: "PREPARING", tone: "blue" as const };
  if (order.status === "pending") return { label: "NEW ORDER", tone: "red" as const };
  return { label: "IN QUEUE", tone: "slate" as const };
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

  const settingsQuery = useQuery({
    queryKey: ["owner-drive-through-settings", restaurantId, branchId],
    queryFn: () => driveThroughApi.getSettings(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
  });

  const defaultPrepMinutes = settingsQuery.data?.asap_prep_minutes ?? 20;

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
    onSuccess: () => {
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setActingId(null),
  });

  const resolvePrepMinutes = (orderId: number) => {
    if (showCustomPrepByOrder[orderId]) {
      const custom = parseInt(customPrepByOrder[orderId] ?? "", 10);
      if (!Number.isNaN(custom) && custom >= 1) return custom;
      return prepByOrder[orderId] ?? defaultPrepMinutes;
    }
    return prepByOrder[orderId] ?? defaultPrepMinutes;
  };

  const runAction = (order: TakeawayOrder, action: string, prep_minutes?: number) => {
    setActingId(order.id);
    actionMutation.mutate({ orderId: order.id, action, prep_minutes });
  };

  const renderAcceptSection = (order: TakeawayOrder) => {
    const busy = actingId === order.id;
    const selectedPrep = prepByOrder[order.id] ?? defaultPrepMinutes;
    const isCustom = Boolean(showCustomPrepByOrder[order.id]);

    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Prep time:</p>
        <div className="flex flex-wrap items-center gap-2">
          {PREP_PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => {
                setPrepByOrder((prev) => ({ ...prev, [order.id]: mins }));
                setShowCustomPrepByOrder((prev) => ({ ...prev, [order.id]: false }));
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-semibold",
                !isCustom && selectedPrep === mins
                  ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]"
                  : "border-gray-200 bg-white text-gray-700",
              )}
            >
              {mins} min
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowCustomPrepByOrder((prev) => ({ ...prev, [order.id]: true }))}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-semibold",
              isCustom ? "border-[#f05a28] bg-[#fff2ec] text-[#f05a28]" : "border-gray-200 bg-white text-gray-700",
            )}
          >
            Custom
          </button>
          {isCustom ? (
            <Input
              type="number"
              min={1}
              className="h-8 w-24"
              placeholder="min"
              value={customPrepByOrder[order.id] ?? ""}
              onChange={(e) => setCustomPrepByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))}
            />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => runAction(order, "accept", resolvePrepMinutes(order.id))}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Accept ✓"}
          </Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setRejectTarget(order)}>
            Reject ✗
          </Button>
        </div>
      </div>
    );
  };

  const renderActions = (order: TakeawayOrder) => {
    const qs = order.queue_status || "waiting";
    const busy = actingId === order.id;

    if (order.status === "pending") {
      return renderAcceptSection(order);
    }

    if (order.status === "confirmed" || order.status === "accepted") {
      return (
        <Button size="sm" disabled={busy} onClick={() => runAction(order, "preparing")}>
          Start Preparing
        </Button>
      );
    }

    if (order.status === "preparing" || qs === "preparing") {
      return (
        <Button size="sm" disabled={busy} onClick={() => runAction(order, "ready")}>
          Mark Ready ✓
        </Button>
      );
    }

    if (qs === "ready") {
      return (
        <Button size="sm" disabled={busy} onClick={() => runAction(order, "at_window")}>
          Call to Window →
        </Button>
      );
    }

    if (qs === "at_window") {
      return (
        <Button size="sm" disabled={busy} onClick={() => runAction(order, "collected")}>
          Mark Collected ✓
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
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <CarFront className="h-7 w-7 text-[#f05a28]" />
              Drive-Through Queue
            </h1>
            <p className="text-sm text-muted-foreground">Live · refreshes every 10 seconds</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSoundOn((v) => !v)}>
              {soundOn ? <Volume2 className="mr-1 h-4 w-4" /> : <VolumeX className="mr-1 h-4 w-4" />}
              {soundOn ? "Sound On" : "Sound Off"}
            </Button>
            <Button variant="link" asChild className="h-auto p-0">
              <Link to="/restaurant-panel/drive-through/settings">Settings →</Link>
            </Button>
          </div>
        </div>

        {queueQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading queue…</p>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <p className="font-medium text-foreground">No active drive-through orders</p>
            <p className="mt-2 text-sm text-muted-foreground">
              New drive-through orders appear here after customers place them. Also check{" "}
              <Link to="/restaurant-panel/orders" className="font-medium text-[#f05a28] hover:underline">
                Live Orders
              </Link>{" "}
              and{" "}
              <Link to="/restaurant-panel/pickup" className="font-medium text-[#f05a28] hover:underline">
                Takeaway &amp; Drive orders
              </Link>
              .
            </p>
            <p className="mt-3 text-xs text-muted-foreground">Branch #{branchId}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const badge = queueBadge(order);
              return (
                <div key={order.id} className="rounded-2xl border bg-white p-5 shadow-sm">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold">#{order.queue_position ?? "—"}</span>
                    <StatusPill label={badge.label} tone={badge.tone} />
                    {order.arrived ? (
                      <Badge className="bg-emerald-600 hover:bg-emerald-600">ARRIVED</Badge>
                    ) : null}
                  </div>
                  <p className="font-semibold">Order #{order.order_number}</p>
                  <p className="mt-1 text-sm">{formatVehicle(order)}</p>
                  {readyTimeLabel(order) ? (
                    <p className="mt-1 text-sm font-medium text-[#f05a28]">{readyTimeLabel(order)}</p>
                  ) : null}
                  <p className="mt-1 text-sm text-muted-foreground">{itemsSummary(order)}</p>
                  <p className="mt-1 text-sm font-medium">₹{order.total_amount}</p>
                  <div className="mt-3">{renderActions(order)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject order?</AlertDialogTitle>
            <AlertDialogDescription>
              Order #{rejectTarget?.order_number} will be rejected and removed from the queue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
            <Label>Reason</Label>
            <Input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Kitchen closed"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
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
