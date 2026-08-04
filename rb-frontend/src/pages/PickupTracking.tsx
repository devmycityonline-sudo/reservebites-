import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow, isPast } from "date-fns";
import {
  ArrowLeft,
  CarFront,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  Headset,
  Loader2,
  MapPin,
  Navigation,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderSupportDialog from "@/components/orders/OrderSupportDialog";
import {
  canCustomerCancel,
  getOrderStatusDisplay,
  getOrderStatusHeadline,
  getPickupTrackingLabels,
  timelineStepIndex,
  timelineStepsForService,
  timestampForStep,
} from "@/components/orders/orderStatusUtils";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { getTableSession } from "@/context/TableContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { driveThroughApi } from "@/services/driveThroughApi";
import { ordersApi } from "@/services/ordersApi";
import { useAuth } from "@/context/AuthContext";
import { useOrderStatusLiveUpdates } from "@/hooks/useOrderStatusLiveUpdates";
import { formatINR } from "@/lib/formatCurrency";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { OrderTrackData, TakeawayOrderStatus } from "@/types/order";

const VEHICLE_LABELS: Record<string, string> = {
  hatchback: "Hatchback",
  sedan: "Sedan",
  suv: "SUV",
  bike: "Bike",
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
  const label = VEHICLE_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1);
  const color = track.customer_vehicle_color || "";
  const number = track.customer_vehicle_number || "\u2014";
  return `${[color, label].filter(Boolean).join(" ")} \u2014 ${number}`;
};

const formatTs = (iso: string | null | undefined) => {
  if (!iso) return null;
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return null;
  }
};

const CountdownRing = ({
  progress,
  label,
  sublabel,
  accent = "orange",
}: {
  progress: number;
  label: string;
  sublabel?: string;
  accent?: "orange" | "emerald";
}) => {
  const size = 132;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, progress));
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor = accent === "emerald" ? "#10b981" : "#f05a28";

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f3f4f6"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-1000 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <p className="font-heading text-2xl font-extrabold tracking-tight text-gray-900">{label}</p>
          {sublabel ? <p className="mt-0.5 text-[11px] font-medium text-gray-500">{sublabel}</p> : null}
        </div>
      </div>
    </div>
  );
};

const PickupTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [pollInterval, setPollInterval] = useState<number | false>(10_000);
  const [copied, setCopied] = useState(false);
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
            cancelled_reason:
              payload.cancelled_reason !== undefined
                ? payload.cancelled_reason
                : current.cancelled_reason,
            rejection_reason:
              payload.rejection_reason !== undefined
                ? payload.rejection_reason
                : current.rejection_reason,
          };
        },
      );
    },
  });

  useEffect(() => {
    setPollInterval(pollIntervalMs);
  }, [pollIntervalMs]);

  const serviceType = track?.service_type ?? "takeaway";
  const labels = getPickupTrackingLabels(serviceType);
  const isDriveThrough = serviceType === "drive_through";
  const isDineIn = serviceType === "dine_in";
  const timelineSteps = timelineStepsForService(serviceType);
  const activeStep = track
    ? track.status === "cancelled" || track.status === "rejected"
      ? -1
      : isDriveThrough
        ? driveThroughStepForTrack(track)
        : timelineStepIndex(track.status, timelineSteps)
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

  const isReadyForPickup =
    !isDriveThrough && (track?.status === "ready" || track?.status === "ready_for_pickup");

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
      toast.success("Restaurant notified \u2014 you're on your way!");
      void queryClient.invalidateQueries({ queryKey: ["pickup-track", orderNumber] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!track) throw new Error("Order not loaded");
      return ordersApi.cancelMyOrder(track.id);
    },
    onSuccess: () => {
      toast.success("Order cancelled");
      void queryClient.invalidateQueries({ queryKey: ["pickup-track", orderNumber] });
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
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

  const countdownProgress = useMemo(() => {
    if (!estimatedAt || !track?.created_at) return 0;
    const start = new Date(track.created_at).getTime();
    const end = new Date(estimatedAt).getTime();
    const total = end - start;
    if (total <= 0) return 100;
    const elapsed = Date.now() - start;
    return Math.min(100, Math.max(0, (elapsed / total) * 100));
  }, [estimatedAt, track?.created_at, remainingSeconds]);

  const directionsUrl = track?.branch_address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(track.branch_address)}`
    : null;

  const copyOrderNumber = async () => {
    if (!track) return;
    try {
      await navigator.clipboard.writeText(track.order_number);
      setCopied(true);
      toast.success("Order number copied!");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy \u2014 please copy manually");
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageContainer>
          <div className="flex min-h-[50vh] items-center justify-center">
            <Loader2 className="h-9 w-9 animate-spin text-muted-foreground" />
          </div>
        </PageContainer>
      </AppLayout>
    );
  }

  if (error || !track) {
    return (
      <AppLayout>
        <PageContainer>
          <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-gray-900">Order not found</p>
            <p className="mt-1 text-sm text-gray-500">
              {error instanceof Error ? error.message : `We couldn't find order ${orderNumber}.`}
            </p>
            <Link to="/orders" className="mt-5 inline-block">
              <Button variant="outline" className="rounded-xl">
                Back to orders
              </Button>
            </Link>
          </div>
        </PageContainer>
      </AppLayout>
    );
  }

  const status = getOrderStatusDisplay(track.status);
  const isTerminalBad = track.status === "cancelled" || track.status === "rejected";
  const isDone = track.status === "picked_up" || track.status === "completed";
  const headline = getOrderStatusHeadline(track.status, serviceType);

  return (
    <AppLayout>
      <PageContainer className="pb-10">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <ModeNavLink to={isAuthenticated ? "/orders" : labels.backPath}>
            <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl hover:bg-gray-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </ModeNavLink>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-2xl font-bold text-gray-900">{labels.pageTitle}</h1>
            <p className="text-sm text-gray-500">Live updates from the kitchen</p>
          </div>
          {!isDone && !isTerminalBad ? (
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live
            </span>
          ) : null}
        </div>

        {/* Hero */}
        <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center gap-4 p-5">
            {track.restaurant_logo ? (
              <img
                src={resolveMediaUrl(track.restaurant_logo)}
                alt=""
                className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-black/5"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-[#f05a28]">
                <UtensilsCrossed className="h-7 w-7" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-heading text-lg font-bold text-gray-900">
                    {track.restaurant_name ?? track.branch_name}
                  </h2>
                  {track.restaurant_name && track.branch_name ? (
                    <p className="text-sm text-gray-500">{track.branch_name}</p>
                  ) : null}
                </div>
                <Badge
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-0.5 text-[11px] font-semibold",
                    status.className,
                  )}
                >
                  {status.label}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Placed {formatTs(track.created_at) ?? "\u2014"}
              </p>
              {track.total_amount ? (
                <p className="mt-0.5 text-base font-bold text-gray-900">
                  {formatINR(track.total_amount)}
                </p>
              ) : null}
            </div>
          </div>

          {/* Status strip */}
          {!isTerminalBad && !isDone ? (
            <div
              className={cn(
                "border-t px-5 py-4",
                isReadyForPickup || isReadyAtLane
                  ? "border-emerald-100 bg-gradient-to-r from-emerald-50 to-white"
                  : "border-orange-100 bg-gradient-to-r from-orange-50/80 to-white",
              )}
            >
              <div className="flex items-start gap-3">
                {isReadyForPickup || isReadyAtLane ? (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
                    <Sparkles className="h-5 w-5 text-emerald-600" />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100">
                    <ShoppingBag className="h-5 w-5 text-[#f05a28]" />
                  </div>
                )}
                <div>
                  <p className="font-heading text-base font-semibold text-gray-900">{headline}</p>
                  <p className="mt-0.5 text-sm text-gray-600">
                    {isReadyForPickup
                      ? labels.readyBannerHint
                      : isReadyAtLane
                        ? labels.readyBannerHint
                        : isDriveThrough
                          ? "We'll update your queue position in real time."
                          : isDineIn
                            ? "We'll notify you when your order is ready to be served."
                            : "We'll notify you when your order is ready."}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {isTerminalBad ? (
            <div className="border-t border-red-100 bg-red-50 px-5 py-4">
              <p className="font-semibold text-red-800">
                {track.status === "cancelled"
                  ? "Your order has been cancelled"
                  : track.status === "rejected"
                    ? "Your order was declined by the restaurant"
                    : `Order ${track.status}`}
              </p>
              <p className="mt-1 text-sm text-red-700">
                {track.rejection_reason ||
                  track.cancelled_reason ||
                  "This order is no longer active."}
              </p>
            </div>
          ) : null}

          {isDone ? (
            <div className="border-t border-emerald-100 bg-emerald-50 px-5 py-4 text-center">
              <PackageCheck className="mx-auto mb-1 h-8 w-8 text-emerald-600" />
              <p className="font-heading text-lg font-semibold text-emerald-800">{labels.doneMessage}</p>
            </div>
          ) : null}
        </div>

        {/* Order number */}
        {!isDone && !isTerminalBad ? (
          <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 px-5 py-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
                {labels.orderCodeLabel}
              </p>
              <p className="mt-2 font-mono text-4xl font-extrabold tracking-[0.15em] text-white sm:text-5xl">
                {track.order_number}
              </p>
              <p className="mt-2 text-sm text-gray-400">{labels.orderCodeHint}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 rounded-xl border-gray-600 bg-gray-800/50 text-gray-200 hover:bg-gray-700 hover:text-white"
                onClick={() => void copyOrderNumber()}
              >
                {copied ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy order number
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Main column */}
          <div className="space-y-5 lg:col-span-3">
            {/* Drive-through queue */}
            {isDriveThrough && !isDone && !isTerminalBad && queuePosition ? (
              <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="bg-gradient-to-r from-[#f05a28]/10 to-orange-50 px-5 py-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-base font-bold text-gray-900">Queue position</h3>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#f05a28] shadow-sm">
                      <Clock3 className="h-3 w-3" />
                      Live
                    </span>
                  </div>
                  <p className="mt-2 font-heading text-4xl font-extrabold text-[#f05a28]">
                    #{queuePosition}
                  </p>
                  {estimatedWait != null ? (
                    <p className="mt-1 text-sm text-gray-600">~{estimatedWait} min estimated wait</p>
                  ) : null}
                </div>
                <div className="px-5 py-4">
                  {track.arrived ? (
                    <p className="mb-3 flex items-center gap-2 text-sm font-medium text-emerald-700">
                      <Check className="h-4 w-4" />
                      Restaurant knows you&apos;ve arrived
                    </p>
                  ) : null}
                  {showImHere ? (
                    <Button
                      className="h-11 w-full rounded-xl bg-[#f05a28] text-white hover:bg-[#d94f21]"
                      onClick={() => imHereMutation.mutate()}
                      disabled={imHereMutation.isPending}
                    >
                      {imHereMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Navigation className="mr-2 h-4 w-4" />
                      )}
                      I&apos;m on my way
                    </Button>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* Countdown / ETA */}
            {!isDone && !isTerminalBad ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="mb-4 font-heading text-base font-bold text-gray-900">
                  {labels.readySectionTitle}
                </h3>
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-8">
                  {isReadyForPickup || isReadyAtLane ? (
                    <CountdownRing
                      progress={100}
                      label="Ready!"
                      sublabel={labels.readyCountdownSublabel}
                      accent="emerald"
                    />
                  ) : formattedReadyTime ? (
                    <CountdownRing
                      progress={countdownProgress}
                      label={
                        estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Almost there"
                      }
                      sublabel={
                        estimatedAt && !isPast(new Date(estimatedAt))
                          ? `Ready by ${formattedReadyTime}`
                          : `Target: ${formattedReadyTime}`
                      }
                      accent={estimatedAt && !isPast(new Date(estimatedAt)) ? "orange" : "emerald"}
                    />
                  ) : track.status === "pending" ? (
                    <div className="flex w-full flex-col items-center rounded-xl bg-gray-50 px-6 py-8 text-center">
                      <Loader2 className="mb-3 h-8 w-8 animate-spin text-[#f05a28]" />
                      <p className="font-medium text-gray-900">Waiting for confirmation</p>
                      <p className="mt-1 text-sm text-gray-500">{labels.waitingConfirmHint}</p>
                    </div>
                  ) : (
                    <CountdownRing
                      progress={countdownProgress}
                      label={estimatedAt && !isPast(new Date(estimatedAt)) ? countdown : "Soon"}
                      sublabel="We'll notify you when it's ready"
                    />
                  )}
                  {formattedReadyTime && !isReadyForPickup && !isReadyAtLane ? (
                    <div className="text-center sm:text-left">
                      <p className="text-sm text-gray-500">Target time</p>
                      <p className="font-heading text-3xl font-extrabold text-gray-900">
                        {formattedReadyTime}
                      </p>
                      {track.scheduled_pickup_time ? (
                        <p className="mt-1 text-xs text-gray-400">
                          Scheduled: {formatTs(track.scheduled_pickup_time)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* Timeline */}
            {!isDone ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="font-heading text-base font-bold text-gray-900">
                    {labels.statusSectionTitle}
                  </h3>
                  {!isTerminalBad ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                      Live
                    </span>
                  ) : null}
                </div>

                <div className="space-y-0">
                  {timelineSteps.map((step, index) => {
                    const isStepDone = index < activeStep;
                    const isActive = index === activeStep && !isTerminalBad;
                    const isLast = index === timelineSteps.length - 1;
                    const ts = timestampForStep(step.keys, track.status_logs ?? []);

                    return (
                      <div key={step.label} className="flex gap-4">
                        <div className="flex flex-col items-center">
                          <div
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300",
                              isStepDone
                                ? "border-[#f05a28] bg-[#f05a28] text-white"
                                : isActive
                                  ? "border-[#f05a28] bg-orange-50 shadow-[0_0_0_4px_rgba(240,90,40,0.15)]"
                                  : "border-gray-200 bg-white",
                            )}
                          >
                            {isStepDone ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                            ) : isActive ? (
                              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#f05a28]" />
                            ) : (
                              <span className="h-2 w-2 rounded-full bg-gray-200" />
                            )}
                          </div>
                          {!isLast ? (
                            <div
                              className={cn(
                                "my-1 min-h-[28px] w-0.5 flex-1 transition-colors duration-300",
                                isStepDone ? "bg-[#f05a28]" : "bg-gray-200",
                              )}
                            />
                          ) : null}
                        </div>

                        <div className={cn("pb-6", isLast && "pb-0")}>
                          <p
                            className={cn(
                              "text-sm font-semibold transition-colors",
                              isStepDone || isActive ? "text-gray-900" : "text-gray-400",
                              isActive && "text-[#f05a28]",
                            )}
                          >
                            {step.label}
                          </p>
                          {ts ? (
                            <p className="mt-0.5 text-xs text-gray-400">{formatTs(ts)}</p>
                          ) : isActive && track.updated_at ? (
                            <p className="mt-0.5 text-xs font-medium text-[#f05a28]">
                              Updated {formatDistanceToNow(new Date(track.updated_at), { addSuffix: true })}
                            </p>
                          ) : isActive ? (
                            <p className="mt-0.5 text-xs font-medium text-[#f05a28]">In progress</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Vehicle */}
            {isDriveThrough && track.customer_vehicle_number && !isDone ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-gray-900">
                  <CarFront className="h-4 w-4 text-[#f05a28]" />
                  Your vehicle
                </h3>
                <p className="text-lg font-semibold text-gray-900">{formatDriveThroughVehicle(track)}</p>
                <p className="mt-1 text-sm text-gray-500">Pull up to the drive-through lane when called</p>
              </section>
            ) : null}

            {/* Kitchen / pickup notes — skip takeaway pickup blurb for seated dine-in */}
            {!isDineIn && (track.pickup_instructions || track.preparation_note) ? (
              <section className="rounded-2xl border border-amber-100 bg-amber-50/50 p-5 shadow-sm">
                <h3 className="mb-2 font-heading text-base font-bold text-gray-900">{labels.instructionsTitle}</h3>
                <p className="text-sm leading-relaxed text-gray-700">
                  {track.preparation_note || track.pickup_instructions}
                </p>
              </section>
            ) : isDineIn && track.preparation_note ? (
              <section className="rounded-2xl border border-amber-100 bg-amber-50/50 p-5 shadow-sm">
                <h3 className="mb-2 font-heading text-base font-bold text-gray-900">{labels.instructionsTitle}</h3>
                <p className="text-sm leading-relaxed text-gray-700">{track.preparation_note}</p>
              </section>
            ) : null}
          </div>

          {/* Sidebar */}
          <div className="space-y-5 lg:col-span-2">
            {/* Restaurant location — takeaway / drive-through only (dine-in guest is already seated) */}
            {!isDineIn && track.branch_address ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm lg:sticky lg:top-6">
                <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-gray-900">
                  <MapPin className="h-4 w-4 text-[#f05a28]" />
                  {labels.locationTitle}
                </h3>
                <p className="font-semibold text-gray-900">{track.branch_name}</p>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{track.branch_address}</p>
                {directionsUrl ? (
                  <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="mt-4 block">
                    <Button className="h-11 w-full rounded-xl bg-[#f05a28] text-white hover:bg-[#d94f21]">
                      <Navigation className="mr-2 h-4 w-4" />
                      Get directions
                      <ExternalLink className="ml-auto h-3.5 w-3.5 opacity-70" />
                    </Button>
                  </a>
                ) : null}
              </section>
            ) : null}

            {/* Order summary */}
            {(track.items?.length ?? 0) > 0 ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="mb-4 font-heading text-base font-bold text-gray-900">Order summary</h3>
                <div className="space-y-3">
                  {track.items!.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                      <span className="text-gray-600">
                        <span className="font-semibold text-gray-900">
                          {item.quantity}{"\u00D7"}{" "}
                        </span>
                        {item.menu_item_name}
                        {item.variant_name ? (
                          <span className="text-gray-400"> ({item.variant_name})</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-medium text-gray-900">{formatINR(item.item_total)}</span>
                    </div>
                  ))}
                </div>
                <Separator className="my-4" />
                <div className="space-y-1.5 text-sm text-gray-600">
                  {parseFloat(String(track.subtotal ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatINR(track.subtotal ?? "0")}</span>
                    </div>
                  ) : null}
                  {parseFloat(String(track.discount_amount ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>Discount</span>
                      <span>−{formatINR(track.discount_amount ?? "0")}</span>
                    </div>
                  ) : null}
                  {parseFloat(String(track.packaging_fee ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>Packaging</span>
                      <span>{formatINR(track.packaging_fee ?? "0")}</span>
                    </div>
                  ) : null}
                  {parseFloat(String(track.platform_fee ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>Platform fee</span>
                      <span>{formatINR(track.platform_fee ?? "0")}</span>
                    </div>
                  ) : null}
                  {parseFloat(String(track.delivery_fee ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>Delivery / lane fee</span>
                      <span>{formatINR(track.delivery_fee ?? "0")}</span>
                    </div>
                  ) : null}
                  {parseFloat(String(track.igst_amount ?? "0")) > 0 || track.is_inter_state_tax ? (
                    <div className="flex justify-between">
                      <span>IGST</span>
                      <span>{formatINR(track.igst_amount ?? track.tax_amount ?? "0")}</span>
                    </div>
                  ) : parseFloat(String(track.cgst_amount ?? "0")) > 0 ||
                    parseFloat(String(track.sgst_amount ?? "0")) > 0 ? (
                    <>
                      <div className="flex justify-between">
                        <span>CGST</span>
                        <span>{formatINR(track.cgst_amount ?? "0")}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>SGST</span>
                        <span>{formatINR(track.sgst_amount ?? "0")}</span>
                      </div>
                    </>
                  ) : parseFloat(String(track.tax_amount ?? "0")) > 0 ? (
                    <div className="flex justify-between">
                      <span>GST</span>
                      <span>{formatINR(track.tax_amount ?? "0")}</span>
                    </div>
                  ) : null}
                  {track.restaurant_gstin_snapshot || track.platform_gstin_snapshot ? (
                    <div className="space-y-0.5 border-t border-gray-50 pt-2 text-xs text-gray-400">
                      {track.restaurant_gstin_snapshot ? (
                        <p>Restaurant GSTIN {track.restaurant_gstin_snapshot}</p>
                      ) : null}
                      {track.platform_gstin_snapshot ? (
                        <p>Platform GSTIN {track.platform_gstin_snapshot}</p>
                      ) : null}
                      {track.invoice_number ? <p>Invoice {track.invoice_number}</p> : null}
                    </div>
                  ) : track.invoice_number ? (
                    <p className="text-xs text-gray-400">Invoice {track.invoice_number}</p>
                  ) : null}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                  <span className="font-heading text-base font-bold text-gray-900">Total</span>
                  <span className="font-heading text-lg font-bold text-gray-900">
                    {formatINR(track.total_amount ?? "0")}
                  </span>
                </div>
                {track.payment_method ? (
                  <p className="mt-2 text-xs capitalize text-gray-400">
                    {track.payment_method}
                    {track.payment_status ? ` \u00B7 ${track.payment_status}` : ""}
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* Actions */}
            <div className="space-y-3">
              {isDineIn ? (
                <Button asChild className="h-11 w-full rounded-xl bg-[#f05a28] hover:bg-[#d94f21]">
                  <Link
                    to={
                      track.table_qr_token
                        ? `/table/${track.table_qr_token}`
                        : getTableSession().tableToken
                          ? `/table/${getTableSession().tableToken}`
                          : labels.backPath
                    }
                  >
                    Order more for this table
                  </Link>
                </Button>
              ) : isTerminalBad ? (
                <Button asChild className="h-11 w-full rounded-xl bg-[#f05a28] hover:bg-[#d94f21]">
                  <ModeNavLink to={labels.backPath}>Order again</ModeNavLink>
                </Button>
              ) : null}

              {isAuthenticated && canCustomerCancel(track.status) ? (
                <Button
                  variant="outline"
                  className="h-11 w-full rounded-xl border-red-200 text-red-500 hover:bg-red-50"
                  disabled={cancelMutation.isPending}
                  onClick={() => void cancelMutation.mutateAsync()}
                >
                  {cancelMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Cancel order
                </Button>
              ) : null}

              {isAuthenticated ? (
                <Button asChild variant="outline" className="h-11 w-full rounded-xl">
                  <Link to={`/orders/${track.id}`}>View order details</Link>
                </Button>
              ) : null}

              {isAuthenticated ? (
                <Button
                  variant="outline"
                  className="h-11 w-full rounded-xl"
                  onClick={() => setSupportOpen(true)}
                >
                  <Headset className="mr-2 h-4 w-4" />
                  Need help with this order?
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </PageContainer>

      <OrderSupportDialog
        order={{
          id: track.id,
          order_number: track.order_number,
          restaurant_name: track.restaurant_name || track.branch_name || "Restaurant",
          total_amount: track.total_amount || "0",
        }}
        open={supportOpen}
        onOpenChange={setSupportOpen}
      />
    </AppLayout>
  );
};

export default PickupTracking;
