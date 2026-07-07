import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow, isPast } from "date-fns";
import { CarFront, Clock3, Headset, MapPin, PackageCheck } from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import OrderSupportDialog from "@/components/orders/OrderSupportDialog";
import { getOrderStatusHeadline } from "@/components/orders/orderStatusUtils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { driveThroughApi } from "@/services/driveThroughApi";
import { ordersApi } from "@/services/ordersApi";
import { useOrderStatusLiveUpdates } from "@/hooks/useOrderStatusLiveUpdates";
import type { OrderTrackData, TakeawayOrderStatus } from "@/types/order";

const takeawayFlow = ["Order Placed", "Confirmed", "Preparing", "Ready", "Picked Up"] as const;
const driveThroughFlow = ["Order Placed", "Confirmed", "Preparing", "Ready at Lane", "Collected"] as const;

const VEHICLE_ICONS: Record<string, string> = {
  hatchback: "🚗",
  sedan: "🚙",
  suv: "🚐",
  bike: "🏍️",
};

const takeawayStepForStatus = (status: TakeawayOrderStatus): number => {
  if (status === "pending") return 0;
  if (status === "accepted" || status === "confirmed") return 1;
  if (status === "preparing") return 2;
  if (status === "ready" || status === "ready_for_pickup") return 3;
  if (status === "picked_up" || status === "completed") return 4;
  if (status === "cancelled" || status === "rejected") return -1;
  return 0;
};

const driveThroughStepForTrack = (track: OrderTrackData): number => {
  if (track.status === "cancelled" || track.status === "rejected") return -1;
  if (track.status === "picked_up" || track.status === "completed") return 4;
  const qs = track.queue_status || "";
  if (qs === "collected") return 4;
  if (qs === "at_window" || qs === "ready") return 3;
  if (track.status === "preparing" || qs === "preparing") return 2;
  if (track.status === "accepted" || track.status === "confirmed") return 1;
  return 0;
};

const formatDriveThroughVehicle = (track: OrderTrackData) => {
  const type = (track.customer_vehicle_type || "sedan").toLowerCase();
  const icon = VEHICLE_ICONS[type] ?? "🚗";
  const color = track.customer_vehicle_color || "";
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const number = track.customer_vehicle_number || "—";
  return `${icon} ${[color, label].filter(Boolean).join(" ")} — ${number}`;
};

const PickupTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [pollInterval, setPollInterval] = useState<number | false>(10_000);
  const [supportOpen, setSupportOpen] = useState(false);

  const { data: track, isLoading, error } = useQuery({
    queryKey: ["pickup-track", orderNumber],
    queryFn: () => ordersApi.trackOrder(orderNumber!),
    enabled: Boolean(orderNumber),
    refetchInterval: pollInterval,
  });

  const { pollIntervalMs } = useOrderStatusLiveUpdates({
    orderIds: track?.id ? [track.id] : [],
    enabled: Boolean(track?.id),
    pollIntervalMs: 10_000,
    onUpdate: (payload) => {
      queryClient.setQueryData<OrderTrackData | undefined>(
        ["pickup-track", orderNumber],
        (current) => {
          if (!current || current.id !== payload.order_id) return current;
          return {
            ...current,
            status: payload.status as TakeawayOrderStatus,
            updated_at: payload.updated_at ?? current.updated_at,
            estimated_ready_time: payload.estimated_ready_at ?? current.estimated_ready_time,
          };
        },
      );
    },
  });

  useEffect(() => {
    setPollInterval(pollIntervalMs);
  }, [pollIntervalMs]);

  const isDriveThrough = track?.service_type === "drive_through";
  const flow = isDriveThrough ? driveThroughFlow : takeawayFlow;
  const activeStep = track
    ? isDriveThrough
      ? driveThroughStepForTrack(track)
      : takeawayStepForStatus(track.status)
    : 0;

  const estimatedAt = track?.estimated_ready_time ?? null;
  const formattedReadyTime = estimatedAt ? format(new Date(estimatedAt), "h:mm a") : null;
  const queuePosition = track?.queue_position ?? null;
  const estimatedWait = track?.estimated_wait_minutes ?? null;
  const isReadyAtLane =
    isDriveThrough &&
    (track?.queue_status === "ready" ||
      track?.queue_status === "at_window" ||
      track?.status === "ready" ||
      track?.status === "ready_for_pickup");

  const showImHere =
    isDriveThrough &&
    !track?.arrived &&
    !isReadyAtLane &&
    track?.status !== "picked_up" &&
    track?.status !== "completed" &&
    track?.status !== "cancelled" &&
    track?.status !== "rejected" &&
    (remainingSeconds <= 15 * 60 || track?.status === "preparing" || track?.status === "ready");

  const imHereMutation = useMutation({
    mutationFn: () => driveThroughApi.imHere(orderNumber!),
    onSuccess: () => {
      toast.success("Restaurant notified — you're on your way!");
      void queryClient.invalidateQueries({ queryKey: ["pickup-track", orderNumber] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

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
          <p className="mt-1 text-sm text-muted-foreground">
            {isDriveThrough ? "Track your place in the drive-through queue." : "Show this at the counter for pickup."}
          </p>
        </div>

        {isDriveThrough && isReadyAtLane && !isDone && !isTerminalBad ? (
          <div className="mb-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-center">
            <p className="text-xl font-bold text-emerald-800">🚗 Pull up to Window now!</p>
            <p className="mt-1 text-sm text-emerald-700">
              {getOrderStatusHeadline(track.status, track.service_type)}
            </p>
          </div>
        ) : null}

        {!isDriveThrough &&
        (track.status === "ready" || track.status === "ready_for_pickup") &&
        !isDone &&
        !isTerminalBad ? (
          <div className="mb-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-center">
            <p className="text-xl font-bold text-emerald-800">
              {getOrderStatusHeadline(track.status, track.service_type)}
            </p>
            <p className="mt-1 text-sm text-emerald-700">Show this screen at the counter to collect your order.</p>
          </div>
        ) : null}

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
          <>
            {isDriveThrough && queuePosition ? (
              <div className="mb-5 rounded-2xl border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Queue position</h2>
                  <Badge variant="secondary" className="gap-1">
                    <Clock3 className="h-3.5 w-3.5" />
                    Live
                  </Badge>
                </div>
                <p className="mt-2 font-heading text-3xl font-extrabold text-primary">
                  You are #{queuePosition} in queue
                </p>
                {estimatedWait != null ? (
                  <p className="mt-1 text-sm text-muted-foreground">~{estimatedWait} min estimated wait</p>
                ) : null}
                {track.arrived ? (
                  <p className="mt-2 text-sm font-medium text-emerald-700">✓ Restaurant knows you&apos;ve arrived</p>
                ) : null}
                {showImHere ? (
                  <Button
                    className="mt-3 w-full bg-[#f05a28] text-white hover:bg-[#d94f21]"
                    onClick={() => imHereMutation.mutate()}
                    disabled={imHereMutation.isPending}
                  >
                    I&apos;m Here
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="mb-5 rounded-2xl border bg-card p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">{isDriveThrough ? "Drive-Through Status" : "Pickup Status"}</h2>
                {!isDriveThrough ? (
                  <Badge variant="secondary" className="gap-1">
                    <Clock3 className="h-3.5 w-3.5" />
                    Live
                  </Badge>
                ) : null}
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
                        <p className={`text-sm font-medium ${isActive ? "text-primary" : ""}`}>
                          {isStepDone ? "✅ " : isActive ? "🔄 " : "⬜ "}
                          {label}
                        </p>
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
          </>
        )}

        {isDriveThrough && track.customer_vehicle_number && !isDone ? (
          <section className="mb-5 rounded-2xl border bg-card p-4">
            <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
              <CarFront className="h-4 w-4 text-[#f05a28]" />
              Your vehicle
            </h2>
            <p className="font-medium">{formatDriveThroughVehicle(track)}</p>
            <p className="mt-1 text-sm text-muted-foreground">Pull up to Drive-Through Lane</p>
          </section>
        ) : null}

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
              <h2 className="mb-1 text-base font-semibold">
                {isDriveThrough ? "Estimated pickup time" : "Estimated Ready In"}
              </h2>
              {isDriveThrough ? (
                formattedReadyTime ? (
                  <>
                    <p className="font-heading text-2xl font-extrabold text-primary">
                      Your order will be ready at <span className="text-3xl">{formattedReadyTime}</span>
                    </p>
                    <p className="mt-2 font-heading text-3xl font-extrabold text-primary">
                      {estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Soon"}
                    </p>
                  </>
                ) : (
                  <p className="font-heading text-xl font-semibold text-primary">
                    Restaurant is preparing your order...
                  </p>
                )
              ) : (
                <>
                  {formattedReadyTime ? (
                    <>
                      <p className="font-heading text-2xl font-extrabold text-primary">
                        Ready by <span className="text-3xl">{formattedReadyTime}</span>
                      </p>
                      <p className="mt-2 font-heading text-3xl font-extrabold text-primary">
                        {estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Soon"}
                      </p>
                    </>
                  ) : track.status === "pending" ? (
                    <p className="font-heading text-lg font-semibold text-primary">
                      Waiting for the restaurant to confirm your pickup time…
                    </p>
                  ) : (
                    <>
                      <p className="font-heading text-4xl font-extrabold text-primary">
                        {estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Soon"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        We will notify you when your order is ready.
                      </p>
                    </>
                  )}
                </>
              )}
              {isDriveThrough && formattedReadyTime ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  Head to the drive-through lane when your order is ready.
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        {(track.pickup_instructions || track.preparation_note) ? (
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-2 text-base font-semibold">Pickup Instructions</h2>
            <p className="text-sm text-muted-foreground">
              {track.preparation_note || track.pickup_instructions}
            </p>
          </section>
        ) : null}

        <Button variant="outline" className="w-full rounded-xl" onClick={() => setSupportOpen(true)}>
          <Headset className="mr-2 h-4 w-4" />
          Need help with this order?
        </Button>
      </div>

      {track ? (
        <OrderSupportDialog
          order={{
            id: track.id,
            order_number: track.order_number,
            restaurant_name: track.restaurant_name || track.branch_name || 'Restaurant',
            total_amount: track.total_amount || '0',
          }}
          open={supportOpen}
          onOpenChange={setSupportOpen}
        />
      ) : null}
    </AppLayout>
  );
};

export default PickupTracking;
