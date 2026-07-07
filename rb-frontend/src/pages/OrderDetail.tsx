import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Crown, Headset, Loader2, MapPin, Phone, Truck, X } from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderReviewActions from "@/components/orders/OrderReviewActions";
import OrderSupportDialog from "@/components/orders/OrderSupportDialog";
import ReorderButton from "@/components/orders/ReorderButton";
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
import { cn } from "@/lib/utils";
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

const OrderDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const orderId = Number(id);
  const [supportOpen, setSupportOpen] = useState(false);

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
        <PageContainer className="py-10 text-center">
          <p className="text-muted-foreground">Order not found</p>
          <Link to="/orders" className="mt-4 inline-block">
            <Button variant="outline">Back to orders</Button>
          </Link>
        </PageContainer>
      </AppLayout>
    );
  }

  const status = getOrderStatusDisplay(order.status);
  const isDelivery = order.service_type === "delivery";
  const activeStep = timelineStepIndex(order.status);
  const trackPath =
    order.service_type === "takeaway"
      ? `/pickup-tracking/${order.order_number}`
      : `/order-tracking/${order.order_number}`;

  return (
    <AppLayout>
      <PageContainer className="max-w-lg py-4 pb-24">
        <div className="mb-5 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-bold truncate">{order.restaurant_name}</h1>
            <p className="text-xs text-muted-foreground">#{order.order_number}</p>
          </div>
          <Badge className={cn("shrink-0 border", status.className)}>{status.label}</Badge>
        </div>

        <section className="mb-4 flex items-center gap-3 rounded-2xl border bg-card p-4">
          {order.restaurant_logo ? (
            <img src={order.restaurant_logo} alt="" className="h-12 w-12 rounded-xl object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-lg">🍽️</div>
          )}
          <div>
            <p className="font-semibold">{order.restaurant_name}</p>
            <p className="text-sm text-muted-foreground">{order.branch_name}</p>
            {order.branch_address ? (
              <p className="text-xs text-muted-foreground">{order.branch_address}</p>
            ) : null}
          </div>
        </section>

        <section className="mb-4 rounded-2xl border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Items</h2>
          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">
                    {item.quantity}× {item.menu_item_name}
                  </p>
                  {item.variant_name ? (
                    <p className="text-xs text-muted-foreground">{item.variant_name}</p>
                  ) : null}
                  {item.selected_addons?.length ? (
                    <p className="text-xs text-muted-foreground">
                      {item.selected_addons.map((a) => a.name).join(", ")}
                    </p>
                  ) : null}
                </div>
                <p className="font-semibold shrink-0">₹{parseFloat(item.item_total).toFixed(0)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-4 rounded-2xl border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Bill details</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>₹{parseFloat(order.subtotal).toFixed(0)}</span>
            </div>
            {isDelivery ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery fee</span>
                <span>
                  {parseFloat(order.delivery_fee ?? "0") === 0
                    ? "FREE"
                    : `₹${parseFloat(order.delivery_fee ?? "0").toFixed(0)}`}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax</span>
              <span>₹{parseFloat(order.tax_amount).toFixed(0)}</span>
            </div>
            {parseFloat(order.discount_amount) > 0 ? (
              <div className="flex justify-between text-green-600">
                <span>Discount</span>
                <span>-₹{parseFloat(order.discount_amount).toFixed(0)}</span>
              </div>
            ) : null}
            {order.loyalty_discount_amount && parseFloat(order.loyalty_discount_amount) > 0 ? (
              <div className="flex justify-between text-green-600">
                <span>Loyalty points</span>
                <span>-₹{parseFloat(order.loyalty_discount_amount).toFixed(0)}</span>
              </div>
            ) : null}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span>₹{parseFloat(order.total_amount).toFixed(0)}</span>
            </div>
            {order.estimated_loyalty_points ? (
              <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">
                <Crown className="h-4 w-4 shrink-0" />
                <span>
                  {order.status === "delivered" || order.status === "completed" || order.status === "picked_up"
                    ? `You earned ${order.estimated_loyalty_points} loyalty points from this order`
                    : `Earn up to ${order.estimated_loyalty_points} points when this order completes`}
                </span>
              </div>
            ) : null}
          </div>
        </section>

        {isDelivery && order.delivery_address_text ? (
          <section className="mb-4 rounded-2xl border bg-card p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-[#f05a28]" />
              Delivery address
            </h2>
            {order.delivery_address_label ? (
              <p className="text-sm font-medium capitalize">{order.delivery_address_label}</p>
            ) : null}
            <p className="text-sm text-muted-foreground">{order.delivery_address_text}</p>
            {order.delivery_instructions ? (
              <p className="mt-2 text-xs text-muted-foreground">Note: {order.delivery_instructions}</p>
            ) : null}
          </section>
        ) : null}

        <section className="mb-4 rounded-2xl border bg-card p-4">
          <h2 className="mb-4 text-sm font-semibold">Order timeline</h2>
          <div className="space-y-4">
            {deliveryTimelineSteps.map((step, index) => {
              const isDone = index < activeStep;
              const isActive = index === activeStep && !["cancelled", "rejected"].includes(order.status);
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
                    <p className={cn("text-sm font-medium", isActive && "text-[#f05a28]")}>{step.label}</p>
                    {ts ? <p className="text-xs text-muted-foreground">{formatTs(ts)}</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {order.delivery_agent_name ? (
          <section className="mb-4 rounded-2xl border border-purple-100 bg-purple-50/50 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-purple-800">
              <Truck className="h-4 w-4" />
              Delivery partner
            </h2>
            <p className="font-medium">{order.delivery_agent_name}</p>
            {order.delivery_agent_phone ? (
              <a href={`tel:${order.delivery_agent_phone}`} className="mt-1 flex items-center gap-1 text-sm text-purple-700">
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
            <div className="flex h-40 items-center justify-center bg-gradient-to-br from-orange-50 to-slate-100">
              <div className="text-center">
                <MapPin className="mx-auto mb-2 h-8 w-8 text-[#f05a28]" />
                <p className="text-sm font-medium">Live tracking map</p>
                <p className="text-xs text-muted-foreground">Map integration coming soon</p>
              </div>
            </div>
          </section>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {order.items.length > 0 ? <ReorderButton order={order} size="default" /> : null}
          {canCustomerCancel(order.status) ? (
            <Button
              variant="outline"
              className="text-destructive border-destructive/30"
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
          <p className="mt-3 text-xs text-muted-foreground">
            {order.status === "pending"
              ? null
              : "This order can no longer be cancelled because the restaurant has accepted it."}
          </p>
        ) : null}
      </PageContainer>
    </AppLayout>
  );
};

export default OrderDetail;
