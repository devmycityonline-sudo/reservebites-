import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Loader2, MapPin, Phone, Truck, X } from "lucide-react";
import { toast } from "sonner";

import DeliveryTipPrompt from "@/components/delivery/DeliveryTipPrompt";
import {
  canCustomerCancel,
  deliveryTimelineSteps,
  getOrderStatusDisplay,
  timelineStepIndex,
  timestampForStep,
} from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { orderApi } from "@/services/customerApi";
import { ordersApi } from "@/services/ordersApi";
import { cn } from "@/lib/utils";
import type { OrderAPI } from "@/types/customer";

const formatTs = (iso: string | null) => {
  if (!iso) return null;
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return null;
  }
};

const OrderTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["order-tracking", orderNumber],
    queryFn: async () => {
      const res = await orderApi.detail(orderNumber!);
      return res.data;
    },
    enabled: Boolean(orderNumber),
    refetchInterval: 10_000,
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!order) throw new Error("Order not loaded");
      return ordersApi.cancelMyOrder(order.id);
    },
    onSuccess: () => {
      toast.success("Order cancelled");
      void queryClient.invalidateQueries({ queryKey: ["order-tracking", orderNumber] });
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const isDelivery = order?.service_type === "delivery";
  const activeStep = useMemo(
    () => (order ? timelineStepIndex(order.status) : 0),
    [order],
  );

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (isError || !order) {
    return (
      <AppLayout>
        <div className="container max-w-lg py-10 text-center">
          <p className="text-muted-foreground">Could not load order {orderNumber}.</p>
          <Link to="/orders" className="mt-4 inline-block">
            <Button variant="outline">Back to orders</Button>
          </Link>
        </div>
      </AppLayout>
    );
  }

  const status = getOrderStatusDisplay(order.status);

  return (
    <AppLayout>
      <div className="container max-w-lg py-4 pb-8">
        <div className="mb-6 flex items-center gap-3">
          <Link to="/orders">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-bold">Order #{order.order_number}</h1>
            <p className="text-sm text-muted-foreground">{order.restaurant_name}</p>
          </div>
          <Badge className={cn("border shrink-0", status.className)}>{status.label}</Badge>
        </div>

        {order.status === "cancelled" ? (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            This order was cancelled.
            {order.cancelled_reason ? ` Reason: ${order.cancelled_reason}` : ""}
          </div>
        ) : null}

        {isDelivery ? (
          <>
            <div className="mb-5 rounded-2xl border bg-card p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">Delivery status</h2>
                <Badge variant="secondary" className="animate-pulse">Live</Badge>
              </div>
              <div className="space-y-4">
                {deliveryTimelineSteps.map((step, index) => {
                  const isDone = index < activeStep;
                  const isActive =
                    index === activeStep && !["cancelled", "rejected"].includes(order.status);
                  const ts = timestampForStep(step.keys, order.status_logs);
                  return (
                    <div key={step.label} className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-1 h-3 w-3 rounded-full border-2",
                          isDone
                            ? "border-[#f05a28] bg-[#f05a28]"
                            : isActive
                              ? "border-[#f05a28] bg-[#f05a28]/30 animate-pulse"
                              : "border-muted-foreground/30",
                        )}
                      />
                      <div>
                        <p className={cn("text-sm font-medium", isActive && "text-[#f05a28]")}>
                          {step.label}
                        </p>
                        {ts ? (
                          <p className="text-xs text-muted-foreground">{formatTs(ts)}</p>
                        ) : isActive ? (
                          <p className="text-xs text-muted-foreground">In progress</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {order.delivery_agent_name ? (
              <section className="mb-4 rounded-2xl border border-purple-100 bg-purple-50/50 p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-purple-800">
                  <Truck className="h-4 w-4" />
                  Your delivery partner
                </h2>
                <p className="font-medium">{order.delivery_agent_name}</p>
                {order.delivery_agent_phone ? (
                  <a
                    href={`tel:${order.delivery_agent_phone}`}
                    className="mt-1 flex items-center gap-1 text-sm text-purple-700"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    {order.delivery_agent_phone}
                  </a>
                ) : null}
                {order.delivery_agent_vehicle ? (
                  <p className="mt-1 text-xs text-muted-foreground">{order.delivery_agent_vehicle}</p>
                ) : null}
              </section>
            ) : null}

            {order.status === "out_for_delivery" ? (
              <section className="mb-4 overflow-hidden rounded-2xl border bg-card">
                <div className="flex h-44 items-center justify-center bg-gradient-to-br from-orange-50 to-slate-100">
                  <div className="text-center">
                    <MapPin className="mx-auto mb-2 h-8 w-8 text-[#f05a28]" />
                    <p className="text-sm font-medium">Live tracking map</p>
                    <p className="text-xs text-muted-foreground">Your order is on the way</p>
                  </div>
                </div>
              </section>
            ) : null}

            {isDelivery && (order.status === "delivered" || order.status === "completed") ? (
              <DeliveryTipPrompt
                orderNumber={order.order_number}
                agentName={order.delivery_agent_name}
              />
            ) : null}

            {order.delivery_address_text ? (
              <section className="mb-4 rounded-2xl border bg-card p-4 text-sm">
                <p className="font-semibold flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#f05a28]" />
                  Delivering to
                </p>
                <p className="mt-1 text-muted-foreground">{order.delivery_address_text}</p>
              </section>
            ) : null}
          </>
        ) : (
          <div className="mb-5 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
            Pickup tracking for this order type is on the pickup page.
          </div>
        )}

        {canCustomerCancel(order.status) ? (
          <Button
            variant="outline"
            className="mb-4 w-full border-destructive/30 text-destructive"
            disabled={cancelMutation.isPending}
            onClick={() => void cancelMutation.mutateAsync()}
          >
            {cancelMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <X className="mr-2 h-4 w-4" />
            )}
            Cancel order
          </Button>
        ) : !canCustomerCancel(order.status) && order.status !== "cancelled" ? (
          <p className="mb-4 text-xs text-muted-foreground">
            Cannot cancel — restaurant has already accepted this order.
          </p>
        ) : null}

        <OrderSummary order={order} />
      </div>
    </AppLayout>
  );
};

const OrderSummary = ({ order }: { order: OrderAPI }) => (
  <div className="rounded-2xl border bg-card p-4">
    <h3 className="mb-3 font-heading text-sm font-semibold">Order summary</h3>
    <div className="space-y-2 text-sm">
      {order.items.map((item) => (
        <div key={item.id} className="flex justify-between">
          <span className="text-muted-foreground">
            {item.quantity}× {item.menu_item_name}
          </span>
          <span>₹{item.item_total}</span>
        </div>
      ))}
      <Separator />
      <div className="flex justify-between">
        <span className="text-muted-foreground">Subtotal</span>
        <span>₹{order.subtotal}</span>
      </div>
      {parseFloat(order.delivery_fee) > 0 ? (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Delivery</span>
          <span>₹{order.delivery_fee}</span>
        </div>
      ) : null}
      <div className="flex justify-between border-t pt-2 font-bold">
        <span>Total</span>
        <span>₹{order.total_amount}</span>
      </div>
    </div>
  </div>
);

export default OrderTracking;
