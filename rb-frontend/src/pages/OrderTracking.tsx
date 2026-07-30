import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  ArrowLeft,
  Bike,
  Car,
  Check,
  Crown,
  ExternalLink,
  Headset,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";

import DeliveryTipPrompt from "@/components/delivery/DeliveryTipPrompt";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderSupportDialog from "@/components/orders/OrderSupportDialog";
import CustomerCancelOrderDialog from "@/components/orders/CustomerCancelOrderDialog";
import {
  canCustomerCancel,
  deliveryTimelineSteps,
  getCustomerCancelBlockedMessage,
  getOrderStatusDisplay,
  getOrderStatusHeadline,
  timelineStepIndex,
  timestampForStep,
} from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ordersApi } from "@/services/ordersApi";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { formatMoneyAmount } from "@/lib/formatMoney";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useOrderStatusLiveUpdates } from "@/hooks/useOrderStatusLiveUpdates";
import type { OrderTrackData } from "@/types/order";

const formatTs = (iso: string | null) => {
  if (!iso) return null;
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return null;
  }
};

const vehicleIcon = (vehicle?: string) => {
  const v = (vehicle || "").toLowerCase();
  if (v.includes("bike") || v.includes("bicycle") || v.includes("scooter")) return Bike;
  if (v.includes("car")) return Car;
  return Truck;
};

const OrderTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [pollInterval, setPollInterval] = useState<number | false>(10_000);
  const [supportOpen, setSupportOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["order-tracking", orderNumber],
    queryFn: () => ordersApi.trackOrder(orderNumber!),
    enabled: Boolean(orderNumber),
    refetchInterval: pollInterval,
  });

  const { pollIntervalMs } = useOrderStatusLiveUpdates({
    orderIds: order?.id ? [order.id] : [],
    enabled: Boolean(order?.id),
    pollIntervalMs: 10_000,
    onUpdate: (payload) => {
      queryClient.setQueryData<OrderTrackData | undefined>(
        ["order-tracking", orderNumber],
        (current) => {
          if (!current || current.id !== payload.order_id) return current;
          return {
            ...current,
            status: payload.status as OrderTrackData["status"],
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

  const cancelMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!order) throw new Error("Order not loaded");
      return ordersApi.cancelMyOrder(order.id, reason);
    },
    onSuccess: () => {
      toast.success("Order cancelled");
      setCancelDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["order-tracking", orderNumber] });
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const isDelivery = order?.service_type === "delivery";
  const activeStep = useMemo(
    () => (order ? timelineStepIndex(order.status, deliveryTimelineSteps) : 0),
    [order],
  );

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
            <p className="mt-1 text-sm text-gray-500">
              We couldn&apos;t load order {orderNumber}.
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

  // Dine-in / takeaway / drive-through use the dedicated tracker (no delivery/pickup mix-up).
  if (order.service_type && order.service_type !== "delivery") {
    return <Navigate to={`/pickup-tracking/${order.order_number}`} replace />;
  }

  const status = getOrderStatusDisplay(order.status);
  const isTerminal = ["cancelled", "rejected", "delivered", "completed"].includes(order.status);
  const cancelBlockedMessage = getCustomerCancelBlockedMessage(order.status);
  const VehicleIcon = vehicleIcon(order.delivery_agent_vehicle);

  return (
    <AppLayout>
      <PageContainer className="pb-10">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <Link to="/orders">
            <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl hover:bg-gray-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-2xl font-bold text-gray-900">Track order</h1>
            <p className="text-sm text-gray-500">#{order.order_number}</p>
          </div>
        </div>

        {/* Hero card */}
        <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center gap-4 p-5">
            {order.restaurant_logo ? (
              <img
                src={resolveMediaUrl(order.restaurant_logo)}
                alt=""
                className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-black/5"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-2xl">
                🍽️
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-heading text-lg font-bold text-gray-900">
                  {order.restaurant_name}
                </h2>
                <Badge
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-0.5 text-[11px] font-semibold",
                    status.className,
                  )}
                >
                  {status.label}
                </Badge>
              </div>
              <p className="mt-0.5 text-sm text-gray-500">
                Placed {formatTs(order.created_at ?? null) ?? "—"}
              </p>
              <p className="mt-1 text-base font-bold text-gray-900">
                ₹{parseFloat(order.total_amount ?? "0").toFixed(0)}
              </p>
              {isAuthenticated && order.estimated_loyalty_points ? (
                <p className="mt-1 flex items-center gap-1 text-xs text-orange-700">
                  <Crown className="h-3.5 w-3.5" />
                  Earn up to {order.estimated_loyalty_points} points when this order completes
                </p>
              ) : null}
            </div>
          </div>

          {isDelivery && !isTerminal ? (
            <div className="border-t border-gray-100 bg-gradient-to-r from-orange-50/80 to-white px-5 py-4">
              <p className="font-heading text-base font-semibold text-gray-900">
                {getOrderStatusHeadline(order.status, order.service_type)}
              </p>
              {order.estimated_delivery_minutes && order.status === "out_for_delivery" ? (
                <p className="mt-0.5 text-sm text-gray-500">
                  Estimated arrival in ~{order.estimated_delivery_minutes} min
                </p>
              ) : null}
            </div>
          ) : null}

          {order.status === "cancelled" || order.status === "rejected" ? (
            <div className="border-t border-red-100 bg-red-50 px-5 py-4 text-sm text-red-800">
              {order.status === "rejected"
                ? "Your order was declined by the restaurant."
                : "Your order has been cancelled."}
              {order.status === "rejected" && order.rejection_reason
                ? ` Reason: ${order.rejection_reason}`
                : null}
              {order.status === "cancelled" && order.cancelled_reason
                ? ` Reason: ${order.cancelled_reason}`
                : null}
            </div>
          ) : null}
        </div>

        {isDelivery ? (
          <div className="grid gap-6 lg:grid-cols-5">
            {/* Main column */}
            <div className="space-y-5 lg:col-span-3">
              {/* Timeline */}
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="font-heading text-base font-bold text-gray-900">
                    Delivery status
                  </h3>
                  {!isTerminal ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                      Live
                    </span>
                  ) : null}
                </div>

                <div className="space-y-0">
                  {deliveryTimelineSteps.map((step, index) => {
                    const isDone = index < activeStep;
                    const isActive =
                      index === activeStep &&
                      !["cancelled", "rejected"].includes(order.status);
                    const isLast = index === deliveryTimelineSteps.length - 1;
                    const ts = timestampForStep(step.keys, order.status_logs ?? []);

                    return (
                      <div key={step.label} className="flex gap-4">
                        <div className="flex flex-col items-center">
                          <div
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                              isDone
                                ? "border-[#f05a28] bg-[#f05a28] text-white"
                                : isActive
                                  ? "border-[#f05a28] bg-orange-50"
                                  : "border-gray-200 bg-white",
                            )}
                          >
                            {isDone ? (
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
                                "my-1 w-0.5 flex-1 min-h-[28px]",
                                isDone ? "bg-[#f05a28]" : "bg-gray-200",
                              )}
                            />
                          ) : null}
                        </div>

                        <div className={cn("pb-6", isLast && "pb-0")}>
                          <p
                            className={cn(
                              "text-sm font-semibold",
                              isDone || isActive ? "text-gray-900" : "text-gray-400",
                              isActive && "text-[#f05a28]",
                            )}
                          >
                            {step.label}
                          </p>
                          {ts ? (
                            <p className="mt-0.5 text-xs text-gray-400">{formatTs(ts)}</p>
                          ) : isActive ? (
                            <p className="mt-0.5 text-xs font-medium text-[#f05a28]">
                              In progress
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Directions while out for delivery */}
              {order.status === "out_for_delivery" && order.delivery_address_text ? (
                <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                  <div className="relative flex h-52 flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-50 via-orange-50/40 to-slate-100 px-6">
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
                      <p className="font-heading text-base font-bold text-gray-900">
                        On the way to you
                      </p>
                      <p className="mt-0.5 text-sm text-gray-500">
                        Open your delivery address in Maps
                      </p>
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.delivery_address_text)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative"
                    >
                      <Button className="h-10 rounded-xl bg-[#f05a28] text-white hover:bg-[#d94f21]">
                        <Navigation className="mr-2 h-4 w-4" />
                        Open in Maps
                        <ExternalLink className="ml-2 h-3.5 w-3.5 opacity-70" />
                      </Button>
                    </a>
                  </div>
                </section>
              ) : null}

              {/* Delivery partner */}
              {order.delivery_agent_name ? (
                <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                  <h3 className="mb-4 font-heading text-base font-bold text-gray-900">
                    Delivery partner
                  </h3>
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-50">
                      <VehicleIcon className="h-6 w-6 text-[#f05a28]" />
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

              {/* Address */}
              {order.delivery_address_text ? (
                <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                  <h3 className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-gray-900">
                    <MapPin className="h-4 w-4 text-[#f05a28]" />
                    Delivering to
                  </h3>
                  <p className="text-sm leading-relaxed text-gray-600">
                    {order.delivery_address_text}
                  </p>
                  {order.delivery_instructions ? (
                    <p className="mt-2 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-500">
                      Note: {order.delivery_instructions}
                    </p>
                  ) : null}
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.delivery_address_text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 block"
                  >
                    <Button variant="outline" className="h-11 w-full rounded-xl">
                      <Navigation className="mr-2 h-4 w-4" />
                      Get directions
                      <ExternalLink className="ml-auto h-3.5 w-3.5 opacity-70" />
                    </Button>
                  </a>
                </section>
              ) : null}

              {isDelivery && (order.status === "delivered" || order.status === "completed") ? (
                <DeliveryTipPrompt
                  orderNumber={order.order_number}
                  agentName={order.delivery_agent_name}
                />
              ) : null}
            </div>

            {/* Sidebar */}
            <div className="space-y-5 lg:col-span-2">
              <OrderSummary order={order} />

              {isAuthenticated && canCustomerCancel(order.status) ? (
                <Button
                  variant="outline"
                  className="h-11 w-full rounded-xl border-red-200 text-red-500 hover:bg-red-50"
                  disabled={cancelMutation.isPending}
                  onClick={() => setCancelDialogOpen(true)}
                >
                  <X className="mr-2 h-4 w-4" />
                  Cancel order
                </Button>
              ) : isAuthenticated && cancelBlockedMessage ? (
                <p className="rounded-xl bg-gray-50 px-4 py-3 text-center text-xs text-gray-500">
                  {cancelBlockedMessage}
                </p>
              ) : null}

              {isAuthenticated && order ? (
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
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center">
            <p className="text-base font-semibold text-gray-900">Pickup order</p>
            <p className="mt-1 text-sm text-gray-500">
              Track pickup and drive-through orders on the dedicated tracking page.
            </p>
            <Button asChild className="mt-5 rounded-xl bg-[#f05a28] hover:bg-[#d94f21]">
              <Link to={`/pickup-tracking/${order.order_number}`}>Go to pickup tracking</Link>
            </Button>
          </div>
        )}
      </PageContainer>

      {order ? (
        <OrderSupportDialog
          order={{
            id: order.id,
            order_number: order.order_number,
            restaurant_name: order.restaurant_name || 'Restaurant',
            total_amount: order.total_amount || '0',
          }}
          open={supportOpen}
          onOpenChange={setSupportOpen}
        />
      ) : null}

      <CustomerCancelOrderDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        isSubmitting={cancelMutation.isPending}
        onConfirm={async (reason) => {
          await cancelMutation.mutateAsync(reason);
        }}
      />
    </AppLayout>
  );
};

const OrderSummary = ({ order }: { order: OrderTrackData }) => (
  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm lg:sticky lg:top-6">
    <h3 className="mb-4 font-heading text-base font-bold text-gray-900">Order summary</h3>
    <div className="space-y-3">
      {(order.items ?? []).map((item) => (
        <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
          <span className="text-gray-600">
            <span className="font-semibold text-gray-900">{item.quantity}×</span>{" "}
            {item.menu_item_name}
            {item.variant_name ? (
              <span className="text-gray-400"> ({item.variant_name})</span>
            ) : null}
          </span>
          <span className="shrink-0 font-medium text-gray-900">₹{formatMoneyAmount(item.item_total)}</span>
        </div>
      ))}
    </div>
    <Separator className="my-4" />
    <div className="space-y-2 text-sm">
      <div className="flex justify-between text-gray-500">
        <span>Subtotal</span>
        <span>₹{order.subtotal ?? "0"}</span>
      </div>
      {parseFloat(order.delivery_fee ?? "0") > 0 ? (
        <div className="flex justify-between text-gray-500">
          <span>Delivery fee</span>
          <span>₹{order.delivery_fee}</span>
        </div>
      ) : null}
      {parseFloat(order.packaging_fee ?? "0") > 0 ? (
        <div className="flex justify-between text-gray-500">
          <span>Packaging fee</span>
          <span>₹{order.packaging_fee}</span>
        </div>
      ) : null}
      {parseFloat(order.platform_fee ?? "0") > 0 ? (
        <div className="flex justify-between text-gray-500">
          <span>Platform fee</span>
          <span>₹{order.platform_fee}</span>
        </div>
      ) : null}
      {parseFloat(order.tax_amount ?? "0") > 0 ? (
        <div className="flex justify-between text-gray-500">
          <span>Taxes</span>
          <span>₹{order.tax_amount}</span>
        </div>
      ) : null}
      {parseFloat(order.discount_amount ?? "0") > 0 ? (
        <div className="flex justify-between text-emerald-600">
          <span>Discount</span>
          <span>−₹{order.discount_amount}</span>
        </div>
      ) : null}
    </div>
    <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
      <span className="font-heading text-base font-bold text-gray-900">Total paid</span>
      <span className="font-heading text-lg font-bold text-gray-900">
        ₹{parseFloat(order.total_amount ?? "0").toFixed(0)}
      </span>
    </div>
    {order.payment_method ? (
      <p className="mt-2 text-xs capitalize text-gray-400">
        {order.payment_method}
        {order.payment_status ? ` · ${order.payment_status}` : ""}
      </p>
    ) : null}
  </div>
);

export default OrderTracking;
