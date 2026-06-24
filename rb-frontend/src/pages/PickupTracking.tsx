import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow, isPast } from "date-fns";
import { Clock3, MapPin, PackageCheck } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ordersApi } from "@/services/ordersApi";
import type { OrderTrackData, TakeawayOrderStatus } from "@/types/order";

const flow = ["Order Placed", "Confirmed", "Preparing", "Ready", "Picked Up"] as const;

const stepForStatus = (status: TakeawayOrderStatus): number => {
  if (status === "pending") return 0;
  if (status === "accepted" || status === "confirmed") return 1;
  if (status === "preparing") return 2;
  if (status === "ready" || status === "ready_for_pickup") return 3;
  if (status === "picked_up" || status === "completed") return 4;
  if (status === "cancelled" || status === "rejected") return -1;
  return 0;
};

const PickupTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const { data: track, isLoading, error } = useQuery({
    queryKey: ["pickup-track", orderNumber],
    queryFn: () => ordersApi.trackOrder(orderNumber!),
    enabled: Boolean(orderNumber),
    refetchInterval: 20_000,
  });

  const activeStep = track ? stepForStatus(track.status) : 0;
  const estimatedAt = track?.estimated_ready_time ?? null;

  useEffect(() => {
    if (!estimatedAt) return;
    const update = () => {
      const target = new Date(estimatedAt);
      const diff = Math.max(0, Math.floor((target.getTime() - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [estimatedAt]);

  const countdown = useMemo(() => {
    const minutes = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
    const seconds = String(remainingSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }, [remainingSeconds]);

  if (isLoading) {
    return (
      <AppLayout>
        <div className="container mx-auto max-w-3xl py-6 text-sm text-muted-foreground">Loading order…</div>
      </AppLayout>
    );
  }

  if (error || !track) {
    return (
      <AppLayout>
        <div className="container mx-auto max-w-3xl py-6">
          <p className="text-sm text-red-600">{error instanceof Error ? error.message : "Order not found"}</p>
        </div>
      </AppLayout>
    );
  }

  const isTerminalBad = track.status === "cancelled" || track.status === "rejected";
  const isDone = track.status === "picked_up" || track.status === "completed";

  return (
    <AppLayout>
      <div className="container mx-auto max-w-3xl py-6">
        <div className="mb-5 rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Order Number</p>
          <h1 className="font-heading text-4xl font-extrabold tracking-wide text-primary">{track.order_number}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Show this at the counter for pickup.</p>
        </div>

        {isTerminalBad ? (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="font-semibold text-red-800">Order {track.status}</p>
            <p className="mt-1 text-sm text-red-700">
              {track.rejection_reason || track.cancelled_reason || "This order is no longer active."}
            </p>
            <Button asChild className="mt-3">
              <Link to="/takeaway">Order Again</Link>
            </Button>
          </div>
        ) : null}

        {isDone ? (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <PackageCheck className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
            <p className="text-lg font-semibold text-emerald-800">Enjoy your meal!</p>
          </div>
        ) : (
          <div className="mb-5 rounded-2xl border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Pickup Status</h2>
              <Badge variant="secondary" className="gap-1">
                <Clock3 className="h-3.5 w-3.5" />
                Live
              </Badge>
            </div>
            <div className="space-y-3">
              {flow.map((label, index) => {
                const isStepDone = index < activeStep;
                const isActive = index === activeStep;
                return (
                  <div key={label} className="flex items-start gap-3">
                    <div className="mt-0.5 flex flex-col items-center">
                      <div
                        className={`h-4 w-4 rounded-full border-2 ${
                          isStepDone
                            ? "border-primary bg-primary"
                            : isActive
                              ? "border-primary bg-primary/20 animate-pulse"
                              : "border-muted-foreground/30"
                        }`}
                      />
                      {index !== flow.length - 1 ? (
                        <div className={`mt-1 h-7 w-0.5 ${isStepDone ? "bg-primary" : "bg-muted-foreground/20"}`} />
                      ) : null}
                    </div>
                    <div className="pb-1">
                      <p className={`text-sm font-medium ${isActive ? "text-primary" : ""}`}>{label}</p>
                      {isActive && track.updated_at ? (
                        <p className="text-xs text-muted-foreground">
                          Updated {formatDistanceToNow(new Date(track.updated_at), { addSuffix: true })}
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mb-5 grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-1 text-base font-semibold">Restaurant</h2>
            <p className="font-medium">{track.branch_name}</p>
            <p className="mt-1 flex items-start gap-1 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              {track.branch_address || "Address not available"}
            </p>
          </section>

          {!isDone && !isTerminalBad ? (
            <section className="rounded-2xl border bg-card p-4">
              <h2 className="mb-1 text-base font-semibold">Estimated Ready In</h2>
              <p className="font-heading text-4xl font-extrabold text-primary">
                {estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Soon"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">We will notify you when your order is ready.</p>
            </section>
          ) : null}
        </div>

        {track.pickup_instructions ? (
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-2 text-base font-semibold">Pickup Instructions</h2>
            <p className="text-sm text-muted-foreground">{track.pickup_instructions}</p>
          </section>
        ) : null}
      </div>
    </AppLayout>
  );
};

export default PickupTracking;
