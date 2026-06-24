import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { differenceInSeconds } from "date-fns";
import { ArrowLeft, Loader2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { orderApi } from "@/services/customerApi";
import { cn } from "@/lib/utils";
import type { OrderAPI, OrderStatus } from "@/types/customer";

const takeawaySteps: { status: OrderStatus | OrderStatus[]; label: string }[] = [
  { status: ["pending"], label: "Order Placed" },
  { status: ["confirmed"], label: "Confirmed" },
  { status: ["preparing"], label: "Preparing" },
  { status: ["ready_for_pickup", "ready"], label: "Ready for Pickup" },
  { status: ["completed"], label: "Picked Up" },
];

const statusIndex = (status: OrderStatus) => {
  const idx = takeawaySteps.findIndex((step) =>
    Array.isArray(step.status) ? step.status.includes(status) : step.status === status,
  );
  return idx >= 0 ? idx : 0;
};

const OrderTracking = () => {
  const { id: orderNumber } = useParams<{ id: string }>();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["order-tracking", orderNumber],
    queryFn: async () => {
      const res = await orderApi.detail(orderNumber!);
      return res.data;
    },
    enabled: Boolean(orderNumber),
    refetchInterval: 12_000,
  });

  const isTakeaway = order?.service_type === "takeaway" || order?.service_type === "drive_through";

  const activeStep = useMemo(() => (order ? statusIndex(order.status) : 0), [order]);

  const countdown = useMemo(() => {
    if (!order?.estimated_ready_at) return null;
    const seconds = Math.max(0, differenceInSeconds(new Date(order.estimated_ready_at), new Date()));
    const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
    const secs = String(seconds % 60).padStart(2, "0");
    return `${minutes}:${secs}`;
  }, [order?.estimated_ready_at, order?.updated_at]);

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

  return (
    <AppLayout>
      <div className="container max-w-lg py-4">
        <div className="mb-6 flex items-center gap-3">
          <Link to="/orders">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <h1 className="font-heading text-xl font-bold">Order #{order.order_number}</h1>
        </div>

        {isTakeaway ? (
          <>
            <div className="mb-5 rounded-2xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">Pickup at</p>
              <p className="font-medium">{order.branch_name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{order.restaurant_name}</p>
            </div>

            <div className="mb-5 rounded-2xl border bg-card p-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">Pickup Status</h2>
                <Badge variant="secondary">Live</Badge>
              </div>
              <div className="space-y-3">
                {takeawaySteps.map((step, index) => {
                  const isDone = index < activeStep;
                  const isActive = index === activeStep;
                  return (
                    <div key={step.label} className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 h-4 w-4 rounded-full border-2",
                          isDone ? "border-primary bg-primary" : isActive ? "border-primary bg-primary/20 animate-pulse" : "border-muted-foreground/30",
                        )}
                      />
                      <div>
                        <p className={cn("text-sm font-medium", isActive ? "text-primary" : "")}>{step.label}</p>
                        {isActive ? <p className="text-xs text-muted-foreground">Current status</p> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {countdown ? (
              <div className="mb-5 rounded-2xl border bg-card p-4 text-center">
                <p className="text-sm text-muted-foreground">Estimated ready in</p>
                <p className="font-heading text-4xl font-extrabold text-primary">{countdown}</p>
              </div>
            ) : null}
          </>
        ) : (
          <div className="mb-5 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
            Live delivery tracking for this order type is not shown here yet. Current status:{" "}
            <span className="font-medium text-foreground">{order.status.replace(/_/g, " ")}</span>
          </div>
        )}

        <OrderSummary order={order} />
      </div>
    </AppLayout>
  );
};

const OrderSummary = ({ order }: { order: OrderAPI }) => (
  <div className="rounded-2xl border bg-card p-4">
    <h3 className="mb-3 font-heading text-sm font-semibold">Order Summary</h3>
    <div className="space-y-2 text-sm">
      {order.items.map((item) => (
        <div key={item.id} className="flex justify-between">
          <span className="text-muted-foreground">
            {item.quantity}x {item.menu_item_name}
          </span>
          <span>₹{item.item_total}</span>
        </div>
      ))}
      <div className="flex justify-between border-t pt-2 font-bold">
        <span>Total</span>
        <span>₹{order.total_amount}</span>
      </div>
    </div>
  </div>
);

export default OrderTracking;
