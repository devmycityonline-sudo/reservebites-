import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ChevronRight, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { canCustomerCancel, getOrderStatusDisplay } from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

const TRACKABLE_STATUSES = new Set<TakeawayOrderStatus>([
  "accepted",
  "confirmed",
  "preparing",
  "ready",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

const formatOrderDate = (iso: string) => {
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return iso;
  }
};

const formatItemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}× ${item.menu_item_name}`).join(", ");

const OrderHistory = () => {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => ordersApi.myOrders(),
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: 30_000,
  });

  const orders = data?.results ?? [];

  const cancelMutation = useMutation({
    mutationFn: (orderId: number) => ordersApi.cancelMyOrder(orderId),
    onSuccess: () => {
      toast.success("Order cancelled");
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <AppLayout>
      <PageContainer className="py-4 max-w-lg">
        <h1 className="text-2xl font-heading font-bold mb-6">My Orders</h1>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted-foreground">No orders yet</p>
            <Link to="/delivery" className="text-[#f05a28] font-medium mt-2 inline-block">
              Browse restaurants
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const status = getOrderStatusDisplay(order.status);
              const canCancel = canCustomerCancel(order.status);
              const trackable = TRACKABLE_STATUSES.has(order.status);
              const trackPath =
                order.service_type === "takeaway"
                  ? `/pickup-tracking/${order.order_number}`
                  : `/order-tracking/${order.order_number}`;

              return (
                <Link
                  key={order.id}
                  to={`/orders/${order.id}`}
                  className="block bg-card rounded-xl border p-4 hover:shadow-md hover:border-[#f05a28]/20 transition-all"
                >
                  <div className="flex items-start gap-3">
                    {order.restaurant_logo ? (
                      <img
                        src={order.restaurant_logo}
                        alt=""
                        className="h-11 w-11 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-lg">
                        🍽️
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="font-heading font-semibold text-sm truncate">{order.restaurant_name}</h3>
                        <Badge className={cn("text-[10px] shrink-0 border", status.className)}>
                          {status.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mb-1">
                        {formatOrderDate(order.created_at)} • ₹{parseFloat(order.total_amount).toFixed(0)}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{formatItemsSummary(order)}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground mt-1" />
                  </div>

                  <div className="mt-3 flex gap-2" onClick={(e) => e.preventDefault()}>
                    {canCancel ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs h-8"
                        disabled={cancelMutation.isPending}
                        onClick={(e) => {
                          e.preventDefault();
                          void cancelMutation.mutateAsync(order.id);
                        }}
                      >
                        <X className="h-3 w-3 mr-1" />
                        Cancel
                      </Button>
                    ) : null}
                    {trackable ? (
                      <Link to={trackPath} onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" className="text-xs h-8 bg-[#f05a28] text-white hover:bg-[#d94f21]">
                          Track
                        </Button>
                      </Link>
                    ) : null}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default OrderHistory;
