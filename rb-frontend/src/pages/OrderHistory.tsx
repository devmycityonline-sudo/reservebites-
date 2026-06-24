import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { RotateCcw, ChevronRight, Loader2, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";
import { format } from "date-fns";
import { toast } from "sonner";

const statusMap: Record<TakeawayOrderStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-yellow-600/10 text-yellow-700 border-0" },
  accepted: { label: "Accepted", className: "bg-blue-600/10 text-blue-600 border-0" },
  confirmed: { label: "Accepted", className: "bg-blue-600/10 text-blue-600 border-0" },
  preparing: { label: "Preparing", className: "bg-orange-600/10 text-orange-600 border-0" },
  ready: { label: "Ready for Pickup", className: "bg-green-600/10 text-green-600 border-0" },
  ready_for_pickup: { label: "Ready for Pickup", className: "bg-green-600/10 text-green-600 border-0" },
  picked_up: { label: "Picked Up", className: "bg-emerald-600/10 text-emerald-700 border-0" },
  completed: { label: "Completed", className: "bg-emerald-600/10 text-emerald-700 border-0" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive border-0" },
  rejected: { label: "Rejected", className: "bg-destructive/10 text-destructive border-0" },
  out_for_delivery: { label: "On the Way", className: "bg-secondary/15 text-secondary border-0" },
  delivered: { label: "Delivered", className: "bg-green-600/10 text-green-600 border-0" },
};

const TRACKABLE_STATUSES = new Set<TakeawayOrderStatus>([
  "accepted",
  "confirmed",
  "preparing",
  "ready",
  "ready_for_pickup",
]);

const REORDER_STATUSES = new Set<TakeawayOrderStatus>([
  "picked_up",
  "completed",
  "cancelled",
  "rejected",
]);

const formatOrderDate = (iso: string) => {
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return iso;
  }
};

const formatItemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ");

const statusDisplay = (status: TakeawayOrderStatus) =>
  statusMap[status] ?? { label: status.replace(/_/g, " "), className: "bg-muted text-muted-foreground border-0" };

const OrderHistory = () => {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => ordersApi.myOrders(),
    staleTime: 0,
    refetchOnMount: true,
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
      <PageContainer className="py-4">
        <h1 className="text-2xl font-heading font-bold mb-6">Order History</h1>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted-foreground">No orders yet</p>
            <Link to="/" className="text-primary font-medium mt-2 inline-block">Browse restaurants</Link>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const status = statusDisplay(order.status);
              const canCancel = order.status === "pending";
              const trackable = TRACKABLE_STATUSES.has(order.status);
              const canReorder = REORDER_STATUSES.has(order.status);
              const trackPath =
                order.service_type === "takeaway"
                  ? `/pickup-tracking/${order.order_number}`
                  : `/order-tracking/${order.order_number}`;

              return (
                <div key={order.id} className="bg-card rounded-xl border p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="font-heading font-semibold text-sm">{order.restaurant_name}</h3>
                      <p className="text-xs text-muted-foreground">
                        #{order.order_number} • {formatOrderDate(order.created_at)}
                      </p>
                    </div>
                    <Badge className={cn("text-xs", status.className)}>{status.label}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-1">{formatItemsSummary(order)}</p>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">₹{parseFloat(order.total_amount).toFixed(0)}</span>
                    <div className="flex gap-2">
                      {canCancel ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs gap-1"
                          disabled={cancelMutation.isPending}
                          onClick={() => void cancelMutation.mutateAsync(order.id)}
                        >
                          {cancelMutation.isPending ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <X className="h-3 w-3" />
                          )}
                          Cancel
                        </Button>
                      ) : null}
                      {canReorder ? (
                        <Button variant="outline" size="sm" className="text-xs gap-1" disabled>
                          <RotateCcw className="h-3 w-3" /> Reorder
                        </Button>
                      ) : null}
                      {trackable ? (
                        <Link to={trackPath}>
                          <Button size="sm" className="text-xs gradient-primary text-primary-foreground gap-1">
                            Track <ChevronRight className="h-3 w-3" />
                          </Button>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default OrderHistory;
