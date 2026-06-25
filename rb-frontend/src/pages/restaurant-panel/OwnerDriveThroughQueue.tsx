import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { useBranchContext } from "@/hooks/useBranchContext";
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
  const prevPendingIds = useRef<Set<number>>(new Set());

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
    }: {
      orderId: number;
      action: string;
      rejection_reason?: string;
    }) => driveThroughApi.queueAction(restaurantId!, branchId!, orderId, action, { rejection_reason }),
    onSuccess: () => {
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setActingId(null),
  });

  const runAction = (order: TakeawayOrder, action: string) => {
    setActingId(order.id);
    actionMutation.mutate({ orderId: order.id, action });
  };

  const renderActions = (order: TakeawayOrder) => {
    const qs = order.queue_status || "waiting";
    const busy = actingId === order.id;

    if (order.status === "pending") {
      return (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => runAction(order, "accept")}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Accept ✓"}
          </Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setRejectTarget(order)}>
            Reject ✗
          </Button>
        </div>
      );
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
          <div className="rounded-2xl border bg-white p-8 text-center text-muted-foreground">
            No active drive-through orders in the queue.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const badge = queueBadge(order);
              return (
                <div key={order.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold">#{order.queue_position ?? "—"}</span>
                    <StatusPill label={badge.label} tone={badge.tone} />
                    {order.arrived ? (
                      <Badge className="bg-emerald-600 hover:bg-emerald-600">ARRIVED</Badge>
                    ) : null}
                  </div>
                  <p className="font-semibold">Order #{order.order_number}</p>
                  <p className="mt-1 text-sm">{formatVehicle(order)}</p>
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
