import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CarFront, Clock3, Loader2, MapPin, Package, UtensilsCrossed, X } from "lucide-react";
import { toast } from "sonner";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderReviewActions from "@/components/orders/OrderReviewActions";
import ReorderButton from "@/components/orders/ReorderButton";
import { canCustomerCancel, getOrderStatusDisplay, getOrderStatusHeadline } from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { canShowOrderReviewTrigger, canShowReviewedBadge } from "@/lib/orderReview";
import { useOrderStatusLiveUpdates } from "@/hooks/useOrderStatusLiveUpdates";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder, TakeawayOrderListResponse, TakeawayOrderStatus } from "@/types/order";

const TRACKABLE_STATUSES = new Set<TakeawayOrderStatus>([
  "accepted",
  "confirmed",
  "preparing",
  "ready",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

const serviceLabel = (type?: string) => {
  if (type === "drive_through") return "Drive-through";
  if (type === "takeaway") return "Takeaway";
  if (type === "delivery") return "Delivery";
  if (type === "dine_in") return "Dine-in";
  return "Order";
};

const serviceBadgeClass = (type?: string) => {
  if (type === "drive_through") return "border-violet-200 bg-violet-50 text-violet-700";
  if (type === "takeaway") return "border-sky-200 bg-sky-50 text-sky-700";
  if (type === "delivery") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  return "border-slate-200 bg-slate-50 text-slate-700";
};

const serviceIcon = (type?: string) => {
  if (type === "drive_through") return CarFront;
  if (type === "delivery") return MapPin;
  if (type === "takeaway") return Package;
  return UtensilsCrossed;
};

const formatOrderDate = (iso: string) => {
  try {
    return format(new Date(iso), "MMM d, h:mm a");
  } catch {
    return iso;
  }
};

const formatItemsSummary = (order: TakeawayOrder) =>
  order.items.map((item) => `${item.quantity}× ${item.menu_item_name}`).join(", ");

const readyLabel = (order: TakeawayOrder) => {
  if (order.status === "ready" || order.status === "ready_for_pickup") {
    return getOrderStatusHeadline(order.status, order.service_type);
  }
  const at = order.estimated_ready_at || order.estimated_ready_time;
  if (at) return `Ready by ${format(new Date(at), "h:mm a")}`;
  if (order.status === "pending") return "Waiting for restaurant to confirm time";
  return null;
};

const trackPathFor = (order: TakeawayOrder) =>
  order.service_type === "delivery"
    ? `/order-tracking/${order.order_number}`
    : `/pickup-tracking/${order.order_number}`;

const OrderHistory = () => {
  const queryClient = useQueryClient();
  const [pollInterval, setPollInterval] = useState<number | false>(30_000);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => ordersApi.myOrders({ page_size: 50 }),
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: pollInterval,
  });

  const orders = data?.results ?? [];

  const trackableOrderIds = useMemo(
    () =>
      orders
        .filter((order) => TRACKABLE_STATUSES.has(order.status))
        .map((order) => order.id),
    [orders],
  );

  const { pollIntervalMs } = useOrderStatusLiveUpdates({
    orderIds: trackableOrderIds,
    enabled: trackableOrderIds.length > 0,
    pollIntervalMs: 30_000,
    onUpdate: (payload) => {
      queryClient.setQueryData<TakeawayOrderListResponse | undefined>(
        ["customer-orders"],
        (current) => {
          if (!current) return current;
          return {
            ...current,
            results: current.results.map((entry) =>
              entry.id === payload.order_id
                ? {
                    ...entry,
                    status: payload.status as TakeawayOrderStatus,
                    updated_at: payload.updated_at ?? entry.updated_at,
                    estimated_ready_at:
                      payload.estimated_ready_at ?? entry.estimated_ready_at,
                  }
                : entry,
            ),
          };
        },
      );
    },
  });

  useEffect(() => {
    setPollInterval(pollIntervalMs);
  }, [pollIntervalMs]);

  const cancelMutation = useMutation({
    mutationFn: (orderId: number) => ordersApi.cancelMyOrder(orderId),
    onSuccess: () => {
      toast.success("Order cancelled");
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleReviewed = (orderId: number, rating: number) => {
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

  return (
    <AppLayout>
      <PageContainer className="py-6">
        <div className="mx-auto w-full max-w-5xl">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="font-heading text-2xl font-bold text-gray-900">My Orders</h1>
              <p className="mt-0.5 text-sm text-gray-500">
                {orders.length} order{orders.length !== 1 ? "s" : ""} placed
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="h-9 w-9 animate-spin text-muted-foreground" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-20 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-orange-50 text-3xl">
                🛒
              </div>
              <p className="text-lg font-bold text-gray-900">No orders yet</p>
              <p className="mt-1 text-sm text-gray-500">Place your first order and track it here.</p>
              <Link
                to="/delivery"
                className="mt-5 inline-flex items-center rounded-xl bg-[#f05a28] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#d94f21]"
              >
                Browse restaurants
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const status = getOrderStatusDisplay(order.status);
                const canCancel = canCustomerCancel(order.status);
                const trackable = TRACKABLE_STATUSES.has(order.status);
                const showReviewActions =
                  canShowOrderReviewTrigger(order) || canShowReviewedBadge(order);
                const trackPath = trackPathFor(order);
                const ServiceIcon = serviceIcon(order.service_type);
                const ready = readyLabel(order);
                const primaryImage =
                  order.items.find((item) => item.menu_item_image?.trim())?.menu_item_image ||
                  order.restaurant_logo;

                return (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-all hover:shadow-md"
                  >
                    <Link to={`/orders/${order.id}`} className="block p-5">
                      <div className="flex gap-5">
                        {primaryImage ? (
                          <img
                            src={primaryImage}
                            alt=""
                            className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-4xl">
                            🍽️
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-heading text-lg font-bold leading-snug text-gray-900">
                              {order.restaurant_name}
                            </h3>
                            <Badge
                              className={cn(
                                "shrink-0 rounded-full border px-3 py-0.5 text-[11px] font-semibold",
                                status.className,
                              )}
                            >
                              {status.label}
                            </Badge>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "gap-1 rounded-full px-2.5 text-[11px] font-semibold",
                                serviceBadgeClass(order.service_type),
                              )}
                            >
                              <ServiceIcon className="h-3 w-3" />
                              {serviceLabel(order.service_type)}
                            </Badge>
                            <span className="text-xs text-gray-400">#{order.order_number}</span>
                            <span className="text-xs text-gray-400">·</span>
                            <span className="text-xs text-gray-400">{formatOrderDate(order.created_at)}</span>
                          </div>

                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-gray-600">
                            {formatItemsSummary(order)}
                          </p>

                          {order.items.some((item) => item.menu_item_image) && (
                            <div className="mt-2 flex gap-1.5">
                              {order.items
                                .slice(0, 5)
                                .filter((item) => item.menu_item_image)
                                .map((item) => (
                                  <img
                                    key={item.id}
                                    src={item.menu_item_image!}
                                    alt={item.menu_item_name}
                                    className="h-9 w-9 rounded-lg object-cover ring-1 ring-black/5"
                                    loading="lazy"
                                  />
                                ))}
                              {order.items.length > 5 && (
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-500">
                                  +{order.items.length - 5}
                                </div>
                              )}
                            </div>
                          )}

                          {ready ? (
                            <div
                              className={cn(
                                "mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                                order.status === "pending"
                                  ? "bg-amber-50 text-amber-600"
                                  : "bg-emerald-50 text-emerald-600",
                              )}
                            >
                              <Clock3 className="h-3.5 w-3.5 shrink-0" />
                              {ready}
                            </div>
                          ) : null}

                          <div className="mt-3 flex items-center justify-end">
                            <span className="text-base font-bold text-gray-900">
                              Total: ₹{parseFloat(order.total_amount).toFixed(0)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>

                    {(canCancel || trackable || showReviewActions || order.items.length > 0) && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-5 py-3">
                        {order.items.length > 0 ? (
                          <ReorderButton order={order} />
                        ) : null}
                        {canCancel ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-xl border-red-200 px-4 text-red-500 hover:bg-red-50"
                            disabled={cancelMutation.isPending}
                            onClick={() => void cancelMutation.mutateAsync(order.id)}
                          >
                            <X className="mr-1.5 h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        ) : null}
                        {trackable ? (
                          <Button
                            size="sm"
                            className="h-9 rounded-xl bg-[#f05a28] px-5 text-white hover:bg-[#d94f21]"
                            asChild
                          >
                            <Link to={trackPath}>Track order</Link>
                          </Button>
                        ) : null}
                        {showReviewActions ? (
                          <OrderReviewActions order={order} onReviewed={handleReviewed} />
                        ) : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </PageContainer>
    </AppLayout>
  );
};

export default OrderHistory;
