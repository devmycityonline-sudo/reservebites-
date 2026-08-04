import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Copy, Crown, ExternalLink, Headset, Loader2, MapPin, Navigation, Phone, Sparkles, Truck, X } from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderReviewActions from "@/components/orders/OrderReviewActions";
import OrderSupportDialog from "@/components/orders/OrderSupportDialog";
import ReorderButton from "@/components/orders/ReorderButton";
import {
  canCustomerCancel,
  getOrderStatusDisplay,
  getOrderStatusHeadline,
  timelineStepIndex,
  timelineStepsForService,
  timestampForStep,
  type TimelineStep,
} from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { canShowOrderReviewTrigger, canShowReviewedBadge } from "@/lib/orderReview";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { cn } from "@/lib/utils";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder, TakeawayOrderListResponse } from "@/types/order";

const formatTs = (iso: string | null) => {
  if (!iso) return null;
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return null;
  }
};

const serviceLabel = (serviceType: string) => {
  switch (serviceType) {
    case "delivery":
      return "Delivery";
    case "drive_through":
      return "Drive-through";
    case "dine_in":
      return "Dine-in";
    case "takeaway":
      return "Pickup";
    default:
      return "Order";
  }
};

const OrderDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const orderId = Number(id);
  const [supportOpen, setSupportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [itemTaxOpen, setItemTaxOpen] = useState(false);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["customer-order", orderId],
    queryFn: () => ordersApi.myOrderDetail(orderId),
    enabled: Number.isFinite(orderId),
    refetchInterval: 10_000,
  });

  const cancelMutation = useMutation({
    mutationFn: () => ordersApi.cancelMyOrder(orderId),
    onSuccess: () => {
      toast.success("Order cancelled");
      void queryClient.invalidateQueries({ queryKey: ["customer-order", orderId] });
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleReviewed = (_reviewedOrderId: number, rating: number) => {
    queryClient.setQueryData<TakeawayOrder | undefined>(["customer-order", orderId], (old) =>
      old ? { ...old, has_review: true, review_rating: rating } : old,
    );
    queryClient.setQueryData<TakeawayOrderListResponse | undefined>(["customer-orders"], (old) => {
      if (!old) return old;
      return {
        ...old,
        results: old.results.map((entry) =>
          entry.id === orderId ? { ...entry, has_review: true, review_rating: rating } : entry,
        ),
      };
    });
  };

  const copyOrderNumber = async (orderNumber: string) => {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setCopied(true);
      toast.success("Order number copied!");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy — please copy manually");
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

  if (isError || !order) {
    return (
      <AppLayout>
        <PageContainer>
          <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-gray-900">Order not found</p>
            <p className="mt-1 text-sm text-gray-500">We couldn&apos;t load this order.</p>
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

  const status = getOrderStatusDisplay(order.status);
  const isDelivery = order.service_type === "delivery";
  const isPickup = order.service_type === "takeaway" || order.service_type === "drive_through";
  const timelineSteps: readonly TimelineStep[] = timelineStepsForService(order.service_type);
  const activeStep = timelineStepIndex(order.status, timelineSteps);
  const isTerminal = ["cancelled", "rejected", "delivered", "completed", "picked_up"].includes(order.status);
  const isActive = !isTerminal;
  const headline = getOrderStatusHeadline(order.status, order.service_type);
  const trackPath =
    order.service_type === "delivery"
      ? `/order-tracking/${order.order_number}`
      : `/pickup-tracking/${order.order_number}`;
  const directionsUrl = order.branch_address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.branch_address)}`
    : null;
  const showTrackCta =
    !canCustomerCancel(order.status) &&
    ["confirmed", "accepted", "preparing", "ready", "ready_for_pickup", "out_for_delivery", "picked_up"].includes(
      order.status,
    );
  const showSupport =
    [
      "delivered",
      "completed",
      "cancelled",
      "rejected",
      "out_for_delivery",
      "picked_up",
      "ready",
      "ready_for_pickup",
      "preparing",
      "confirmed",
      "accepted",
    ].includes(order.status);
  const showStickyActions =
    canCustomerCancel(order.status) ||
    order.items.length > 0 ||
    canShowOrderReviewTrigger(order) ||
    canShowReviewedBadge(order) ||
    showSupport;

  const stickyOrderActions = (fullWidth: boolean) => {
    const mobileCell = "h-10 w-full min-w-0 truncate px-2 text-sm";
    const actions: React.ReactNode[] = [];

    if (order.items.length > 0) {
      actions.push(
        <ReorderButton
          key="reorder"
          order={order}
          size="default"
          className={cn("h-10 rounded-lg", fullWidth ? "w-full" : mobileCell)}
        />,
      );
    }
    if (canCustomerCancel(order.status)) {
      actions.push(
        <Button
          key="cancel"
          variant="outline"
          className={cn(
            "h-10 rounded-lg border-red-200 text-red-500 hover:bg-red-50",
            fullWidth ? "w-full" : mobileCell,
          )}
          disabled={cancelMutation.isPending}
          onClick={() => void cancelMutation.mutateAsync()}
        >
          {cancelMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <X className="mr-2 h-4 w-4 shrink-0" />
          )}
          Cancel order
        </Button>,
      );
    }
    if (canShowOrderReviewTrigger(order) || canShowReviewedBadge(order)) {
      actions.push(
        <OrderReviewActions
          key="review"
          order={order}
          onReviewed={handleReviewed}
          buttonSize="default"
          buttonClassName={fullWidth ? undefined : mobileCell}
        />,
      );
    }
    if (showSupport) {
      actions.push(
        <Button
          key="support"
          variant="outline"
          className={cn("h-10 rounded-lg", fullWidth ? "w-full" : mobileCell)}
          onClick={() => setSupportOpen(true)}
        >
          <Headset className="mr-2 h-4 w-4 shrink-0" />
          Need help?
        </Button>,
      );
    }

    if (fullWidth) return <>{actions}</>;

    const odd = actions.length % 2 === 1;
    return (
      <>
        {actions.map((action, index) => (
          <div
            key={index}
            className={cn(odd && index === actions.length - 1 && "col-span-2")}
          >
            {action}
          </div>
        ))}
      </>
    );
  };

  return (
    <AppLayout>
      {/* AppLayout already clears BottomNav (pb-20); only add room for the sticky action bar. */}
      <PageContainer className={cn("py-4 lg:pb-6", showStickyActions ? "pb-28" : undefined)}>
        {/* Header */}
        <div className="mb-4 flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-lg hover:bg-gray-100"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-bold text-gray-900">Order details</h1>
            <p className="text-xs text-gray-500">
              {serviceLabel(order.service_type)} · #{order.order_number}
            </p>
          </div>
          {isActive ? (
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live
            </span>
          ) : null}
        </div>

        {/* Hero */}
        <div className="relative mb-4 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <Badge
            className={cn(
              "absolute right-3 top-3 shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
              status.className,
            )}
          >
            {status.label}
          </Badge>

          <div className="flex items-start gap-3 p-4 pr-24">
            {order.restaurant_logo ? (
              <img
                src={resolveMediaUrl(order.restaurant_logo)}
                alt=""
                className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-black/5"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-xl">
                🍽️
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="font-heading text-lg font-bold text-gray-900">
                {order.restaurant_name}
              </h2>
              <p className="text-xs text-gray-500">{order.branch_name}</p>
              <p className="mt-1 text-xs text-gray-500">
                Placed {formatTs(order.created_at) ?? "—"}
              </p>
              <p className="mt-0.5 text-base font-bold text-gray-900">
                ₹{parseFloat(order.total_amount).toFixed(0)}
              </p>
            </div>
          </div>

          {isActive ? (
            <div
              className={cn(
                "border-t px-4 py-3",
                ["ready", "ready_for_pickup"].includes(order.status)
                  ? "border-emerald-100 bg-emerald-50/50"
                  : "border-orange-100 bg-orange-50/50",
              )}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  {["ready", "ready_for_pickup"].includes(order.status) ? (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                    </div>
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-100">
                      <Truck className="h-4 w-4 text-[#f05a28]" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{headline}</p>
                    {order.estimated_ready_at ? (
                      <p className="mt-0.5 text-xs text-gray-600">
                        Est. ready {formatTs(order.estimated_ready_at)}
                      </p>
                    ) : null}
                  </div>
                </div>
                {showTrackCta ? (
                  <Link to={trackPath} className="shrink-0">
                    <Button className="h-9 w-full rounded-lg bg-[#f05a28] px-4 text-sm text-white hover:bg-[#d94f21] sm:w-auto">
                      <Navigation className="mr-1.5 h-3.5 w-3.5" />
                      Track live
                    </Button>
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}


          {order.status === "cancelled" || order.status === "rejected" ? (
            <div className="border-t border-red-100 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {order.cancelled_reason || order.rejection_reason || "This order is no longer active."}
            </div>
          ) : null}
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {showTrackCta ? (
            <Link to={trackPath} className="lg:hidden">
              <Button className="h-9 rounded-lg bg-[#f05a28] text-sm text-white hover:bg-[#d94f21]">
                <Navigation className="mr-2 h-4 w-4" />
                Track live
              </Button>
            </Link>
          ) : null}
          {!canCustomerCancel(order.status) &&
          ["confirmed", "preparing", "ready", "out_for_delivery", "picked_up"].includes(order.status) ? (
            <Link to={trackPath}>
              <Button className="bg-[#f05a28] text-white hover:bg-[#d94f21]">Track live</Button>
            </Link>
          ) : null}
          <OrderReviewActions
            order={order}
            onReviewed={handleReviewed}
            buttonSize="default"
          />
          {["delivered", "completed", "cancelled", "rejected", "out_for_delivery", "picked_up", "ready", "ready_for_pickup", "preparing", "confirmed", "accepted"].includes(order.status) ? (
            <Button variant="outline" onClick={() => setSupportOpen(true)}>
              <Headset className="mr-2 h-4 w-4" />
              Need help?
            </Button>
          ) : null}
        </div>

        <OrderSupportDialog
          order={{
            id: order.id,
            order_number: order.order_number,
            restaurant_name: order.restaurant_name,
            total_amount: order.total_amount,
          }}
          open={supportOpen}
          onOpenChange={setSupportOpen}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ["customer-support-tickets"] });
          }}
        />

        {!canCustomerCancel(order.status) && order.status !== "cancelled" ? (
          <p className="mb-3 text-xs text-muted-foreground">
            {order.status === "pending"
              ? null
              : "This order can no longer be cancelled because the restaurant has accepted it."}
          </p>
        ) : null}

        {/* Order number strip for active pickup */}
        {isPickup && isActive ? (
          <div className="mb-4 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 px-4 py-4">
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                <div className="text-center sm:text-left">
                  <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
                    Pickup code
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold tracking-wider text-white">
                    {order.order_number}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-gray-600 bg-gray-800/50 text-gray-200 hover:bg-gray-700 hover:text-white"
                  onClick={() => void copyOrderNumber(order.order_number)}
                >
                  {copied ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-5">
          {/* Main column */}
          <div className="space-y-3 lg:col-span-3">
            {/* Timeline */}
            <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-gray-900">Order timeline</h3>
                {isActive ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Live
                  </span>
                ) : null}
              </div>

              <div className="space-y-0">
                {timelineSteps.map((step, index) => {
                  const isDone = index < activeStep;
                  const isCurrent =
                    index === activeStep && !["cancelled", "rejected"].includes(order.status);
                  const isUpcoming = !isDone && !isCurrent;
                  const isLast = index === timelineSteps.length - 1;
                  const ts = timestampForStep(step.keys, order.status_logs);

                  return (
                    <div key={step.label} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <div
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-300",
                            isDone && "bg-[#f05a28] text-white",
                            isCurrent &&
                              "border-2 border-[#f05a28] bg-orange-50 shadow-[0_0_0_3px_rgba(240,90,40,0.12)]",
                            isUpcoming && "border-2 border-gray-200 bg-gray-50",
                          )}
                        >
                          {isDone ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : isCurrent ? (
                            <span className="relative flex h-2.5 w-2.5">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f05a28] opacity-40" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#f05a28]" />
                            </span>
                          ) : (
                            <span className="h-2 w-2 rounded-full bg-gray-300" />
                          )}
                        </div>
                        {!isLast ? (
                          <div
                            className={cn(
                              "my-1 min-h-[1.25rem] w-0.5 flex-1 rounded-full transition-colors duration-300",
                              isDone ? "bg-[#f05a28]" : "bg-gray-200",
                            )}
                          />
                        ) : null}
                      </div>

                      <div className={cn("pb-4", isLast && "pb-0")}>
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            isDone && "text-gray-900",
                            isCurrent && "text-[#f05a28]",
                            isUpcoming && "text-gray-400",
                          )}
                        >
                          {step.label}
                        </p>
                        {ts ? (
                          <p className="mt-0.5 text-xs text-gray-500">{formatTs(ts)}</p>
                        ) : isCurrent ? (
                          <p className="mt-0.5 text-xs font-medium text-[#f05a28]">In progress</p>
                        ) : isUpcoming ? (
                          <p className="mt-0.5 text-xs text-gray-300">Upcoming</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Delivery address */}
            {isDelivery && order.delivery_address_text ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-gray-900">
                  <MapPin className="h-4 w-4 text-[#f05a28]" />
                  Delivering to
                </h3>
                {order.delivery_address_label ? (
                  <p className="text-sm font-medium capitalize text-gray-900">
                    {order.delivery_address_label}
                  </p>
                ) : null}
                <p className="mt-0.5 text-sm leading-relaxed text-gray-600">
                  {order.delivery_address_text}
                </p>
                {order.delivery_instructions ? (
                  <p className="mt-2 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-500">
                    Note: {order.delivery_instructions}
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* Restaurant location for pickup */}
            {isPickup && order.branch_address ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-gray-900">
                  <MapPin className="h-4 w-4 text-[#f05a28]" />
                  Pickup location
                </h3>
                <p className="text-sm leading-relaxed text-gray-600">{order.branch_address}</p>
                {directionsUrl ? (
                  <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block">
                    <Button variant="outline" className="h-10 rounded-xl">
                      <Navigation className="mr-2 h-4 w-4" />
                      Get directions
                      <ExternalLink className="ml-auto h-3.5 w-3.5 opacity-50" />
                    </Button>
                  </a>
                ) : null}
              </section>
            ) : null}

            {/* Delivery partner */}
            {order.delivery_agent_name ? (
              <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-gray-900">Delivery partner</h3>
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50">
                    <Truck className="h-5 w-5 text-[#f05a28]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">{order.delivery_agent_name}</p>
                    {order.delivery_agent_vehicle ? (
                      <p className="mt-0.5 text-sm capitalize text-gray-500">
                        {order.delivery_agent_vehicle}
                      </p>
                    ) : null}
                  </div>
                  {order.delivery_agent_phone ? (
                    <a href={`tel:${order.delivery_agent_phone}`}>
                      <Button
                        size="sm"
                        className="h-10 rounded-xl bg-[#f05a28] px-4 text-white hover:bg-[#d94f21]"
                      >
                        <Phone className="mr-1.5 h-4 w-4" />
                        Call
                      </Button>
                    </a>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* Map placeholder */}
            {order.status === "out_for_delivery" ? (
              <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="relative flex h-36 items-center justify-center bg-gradient-to-br from-slate-50 via-orange-50/40 to-slate-100">
                  <div
                    className="absolute inset-0 opacity-[0.35]"
                    style={{
                      backgroundImage:
                        "radial-gradient(circle at 1px 1px, #d1d5db 1px, transparent 0)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                  <div className="relative text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-md ring-1 ring-black/5">
                      <MapPin className="h-7 w-7 text-[#f05a28]" />
                    </div>
                    <p className="font-heading text-base font-bold text-gray-900">On the way to you</p>
                    <p className="mt-0.5 text-sm text-gray-500">Live map tracking coming soon</p>
                  </div>
                </div>
              </section>
            ) : null}
          </div>

          {/* Sidebar */}
          <aside className="flex flex-col gap-3 lg:col-span-2 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-1.5rem)]">
            {/* Items + bill */}
            <section className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="border-b border-gray-100 px-4 py-2.5">
                <h3 className="text-sm font-bold text-gray-900">Order summary</h3>
              </div>

              <div className="divide-y divide-gray-100 px-4">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold text-gray-900">{item.quantity}×</span>{" "}
                      <span className="text-gray-700">{item.menu_item_name}</span>
                      {item.variant_name ? (
                        <p className="text-xs text-gray-400">{item.variant_name}</p>
                      ) : null}
                      {item.selected_addons?.length ? (
                        <p className="text-xs text-gray-400">
                          {item.selected_addons.map((a) => a.name).join(", ")}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-semibold text-gray-900">
                      ₹{formatMoneyAmount(item.item_total)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 border-t border-gray-100 px-4 py-3 text-sm">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal</span>
                  <span>₹{parseFloat(order.subtotal).toFixed(2)}</span>
                </div>
                {isDelivery ? (
                  <div className="flex justify-between text-gray-500">
                    <span>Delivery fee</span>
                    <span>
                      {parseFloat(order.delivery_fee ?? "0") === 0
                        ? "FREE"
                        : `₹${parseFloat(order.delivery_fee ?? "0").toFixed(2)}`}
                    </span>
                  </div>
                ) : null}
                {parseFloat(order.packaging_fee ?? "0") > 0 ? (
                  <div className="flex justify-between text-gray-500">
                    <span>Packaging fee</span>
                    <span>₹{parseFloat(order.packaging_fee ?? "0").toFixed(2)}</span>
                  </div>
                ) : null}
                {parseFloat(order.platform_fee ?? "0") > 0 ? (
                  <div className="flex justify-between text-gray-500">
                    <span>Platform fee</span>
                    <span>₹{parseFloat(order.platform_fee ?? "0").toFixed(2)}</span>
                  </div>
                ) : null}
                {order.is_inter_state_tax && !order.restaurant_tax_amount ? (
                  <div className="flex justify-between text-gray-500">
                    <span>IGST</span>
                    <span>₹{parseFloat(order.igst_amount ?? order.tax_amount).toFixed(2)}</span>
                  </div>
                ) : order.restaurant_tax_amount != null ? (
                  <>
                    <div className="border-t border-gray-50 pt-1 text-xs font-medium text-gray-600">
                      Restaurant (GSTIN {order.restaurant_gstin_snapshot || "—"})
                    </div>
                    {parseFloat(order.restaurant_igst_amount ?? "0") > 0 ? (
                      <div className="flex justify-between text-gray-500">
                        <span>IGST</span>
                        <span>₹{parseFloat(order.restaurant_igst_amount ?? "0").toFixed(2)}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-gray-500">
                          <span>CGST</span>
                          <span>₹{parseFloat(order.restaurant_cgst_amount ?? "0").toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-500">
                          <span>SGST</span>
                          <span>₹{parseFloat(order.restaurant_sgst_amount ?? "0").toFixed(2)}</span>
                        </div>
                      </>
                    )}
                    {parseFloat(order.restaurant_cess_amount ?? "0") > 0 ? (
                      <div className="flex justify-between text-gray-500">
                        <span>Cess</span>
                        <span>₹{parseFloat(order.restaurant_cess_amount ?? "0").toFixed(2)}</span>
                      </div>
                    ) : null}
                    {parseFloat(order.platform_tax_amount ?? "0") > 0 ? (
                      <>
                        <div className="border-t border-gray-50 pt-1 text-xs font-medium text-gray-600">
                          Platform — ReserveBites (GSTIN {order.platform_gstin_snapshot || "—"})
                        </div>
                        {parseFloat(order.platform_igst_amount ?? "0") > 0 ? (
                          <div className="flex justify-between text-gray-500">
                            <span>IGST</span>
                            <span>₹{parseFloat(order.platform_igst_amount ?? "0").toFixed(2)}</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between text-gray-500">
                              <span>CGST</span>
                              <span>₹{parseFloat(order.platform_cgst_amount ?? "0").toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-gray-500">
                              <span>SGST</span>
                              <span>₹{parseFloat(order.platform_sgst_amount ?? "0").toFixed(2)}</span>
                            </div>
                          </>
                        )}
                        {parseFloat(order.platform_cess_amount ?? "0") > 0 ? (
                          <div className="flex justify-between text-gray-500">
                            <span>Cess</span>
                            <span>₹{parseFloat(order.platform_cess_amount ?? "0").toFixed(2)}</span>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : (
                  <>
                    {parseFloat(order.cgst_amount ?? "0") > 0 || parseFloat(order.sgst_amount ?? "0") > 0 ? (
                      <>
                        <div className="flex justify-between text-gray-500">
                          <span>CGST</span>
                          <span>₹{parseFloat(order.cgst_amount ?? "0").toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-500">
                          <span>SGST</span>
                          <span>₹{parseFloat(order.sgst_amount ?? "0").toFixed(2)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-gray-500">
                        <span>Tax</span>
                        <span>₹{parseFloat(order.tax_amount).toFixed(2)}</span>
                      </div>
                    )}
                  </>
                )}
                {order.invoice_number ? (
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>Invoice</span>
                    <span>{order.invoice_number}</span>
                  </div>
                ) : null}
                {order.items.some(
                  (item) => item.hsn_sac_code || parseFloat(item.tax_amount ?? "0") > 0,
                ) ? (
                  <div className="border-t border-gray-50 pt-2">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between text-xs font-medium text-gray-600"
                      onClick={() => setItemTaxOpen((open) => !open)}
                    >
                      <span>Tax breakdown by item</span>
                      {itemTaxOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {itemTaxOpen ? (
                      <ul className="mt-2 space-y-2 text-xs text-gray-500">
                        {order.items.map((item) => (
                          <li key={`tax-${item.id}`} className="rounded-lg bg-gray-50 px-2.5 py-2">
                            <p className="font-medium text-gray-700">
                              {item.quantity}× {item.menu_item_name}
                            </p>
                            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
                              <span>HSN {item.hsn_sac_code || "—"}</span>
                              <span>{item.tax_category_name || "—"}</span>
                              <span>CGST {parseFloat(item.cgst_percent ?? "0").toFixed(2)}%</span>
                              <span>SGST {parseFloat(item.sgst_percent ?? "0").toFixed(2)}%</span>
                              {parseFloat(item.igst_percent ?? "0") > 0 ? (
                                <span>IGST {parseFloat(item.igst_percent ?? "0").toFixed(2)}%</span>
                              ) : null}
                              <span className="font-medium text-gray-700">
                                Tax ₹{parseFloat(item.tax_amount ?? "0").toFixed(2)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
                {parseFloat(order.discount_amount) > 0 ? (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span>−₹{parseFloat(order.discount_amount).toFixed(0)}</span>
                  </div>
                ) : null}
                {order.loyalty_discount_amount && parseFloat(order.loyalty_discount_amount) > 0 ? (
                  <div className="flex justify-between text-emerald-600">
                    <span>Loyalty points</span>
                    <span>−₹{parseFloat(order.loyalty_discount_amount).toFixed(0)}</span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3">
                <span className="text-sm font-bold text-gray-900">Total paid</span>
                <span className="text-lg font-bold text-gray-900">
                  ₹{parseFloat(order.total_amount).toFixed(0)}
                </span>
              </div>

              {order.payment_method ? (
                <p className="border-t border-gray-100 px-4 py-2 text-xs capitalize text-gray-400">
                  {order.payment_method}
                  {order.payment_status ? ` · ${order.payment_status}` : ""}
                </p>
              ) : null}

              {order.estimated_loyalty_points ? (
                <div className="mx-4 mb-4 flex items-start gap-2 rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">
                  <Crown className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {order.status === "delivered" || order.status === "completed" || order.status === "picked_up"
                      ? `You earned ${order.estimated_loyalty_points} loyalty points`
                      : `Earn up to ${order.estimated_loyalty_points} points when this order completes`}
                  </span>
                </div>
              ) : null}
            </section>

            {/* Desktop: sticky action bar at bottom of right column */}
            {showStickyActions ? (
              <div className="hidden shrink-0 space-y-2 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm lg:block">
                {stickyOrderActions(true)}
              </div>
            ) : null}

            {/* Secondary actions — desktop only note */}
            {!canCustomerCancel(order.status) && order.status !== "cancelled" && order.status !== "pending" ? (
              <p className="hidden rounded-lg bg-gray-50 px-3 py-2 text-center text-xs text-gray-500 lg:block">
                This order can no longer be cancelled because the restaurant has accepted it.
              </p>
            ) : null}
          </aside>
        </div>

        {/* Mobile: fixed footer above BottomNav — 2-col grid for narrow widths */}
        {showStickyActions ? (
          <div className="fixed inset-x-0 bottom-16 z-40 border-t border-gray-200 bg-white/95 px-3 py-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:hidden">
            <div className="mx-auto grid max-w-7xl grid-cols-2 gap-2">
              {stickyOrderActions(false)}
            </div>
          </div>
        ) : null}
      </PageContainer>
    </AppLayout>
  );
};

export default OrderDetail;
