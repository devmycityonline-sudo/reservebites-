import { useCallback, useEffect, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { RotateCcw, ChevronRight, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { orderApi } from "@/services/customerApi";
import type { OrderAPI } from "@/types/customer";
import { format } from "date-fns";
import { toast } from "sonner";

const statusMap: Record<string, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-yellow-600/10 text-yellow-700 border-0" },
  confirmed: { label: "Confirmed", className: "bg-blue-600/10 text-blue-600 border-0" },
  preparing: { label: "Preparing", className: "bg-orange-600/10 text-orange-600 border-0" },
  ready: { label: "Ready", className: "bg-secondary/15 text-secondary border-0" },
  out_for_delivery: { label: "On the Way", className: "bg-secondary/15 text-secondary border-0" },
  delivered: { label: "Delivered", className: "bg-green-600/10 text-green-600 border-0" },
  completed: { label: "Completed", className: "bg-green-600/10 text-green-600 border-0" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive border-0" },
};

const formatOrderDate = (iso: string) => {
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return iso;
  }
};

const formatItemsSummary = (order: OrderAPI) =>
  order.items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ");

const OrderHistory = () => {
  const [orders, setOrders] = useState<OrderAPI[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await orderApi.list();
      setOrders(res.data);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleCancel = async (orderNumber: string) => {
    setCancellingId(orderNumber);
    try {
      await orderApi.cancel(orderNumber);
      toast.success("Order cancelled");
      await loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setCancellingId(null);
    }
  };

  const isTrackable = (status: string) =>
    ["out_for_delivery", "preparing", "confirmed", "ready"].includes(status);

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <h1 className="text-2xl font-heading font-bold mb-6">Order History</h1>

        {loading ? (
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
              const status = statusMap[order.status] ?? statusMap.pending;
              const canCancel = order.status === "pending" || order.status === "confirmed";
              const trackable = isTrackable(order.status);

              return (
                <div key={order.order_number} className="bg-card rounded-xl border p-4 hover:shadow-md transition-shadow">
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
                      {canCancel && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs gap-1"
                          disabled={cancellingId === order.order_number}
                          onClick={() => void handleCancel(order.order_number)}
                        >
                          {cancellingId === order.order_number ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <X className="h-3 w-3" />
                          )}
                          Cancel
                        </Button>
                      )}
                      {order.status === "delivered" || order.status === "completed" ? (
                        <Button variant="outline" size="sm" className="text-xs gap-1">
                          <RotateCcw className="h-3 w-3" /> Reorder
                        </Button>
                      ) : null}
                      {trackable && (
                        <Link to={`/order-tracking/${order.order_number}`}>
                          <Button size="sm" className="text-xs gradient-primary text-primary-foreground gap-1">
                            Track <ChevronRight className="h-3 w-3" />
                          </Button>
                        </Link>
                      )}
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
