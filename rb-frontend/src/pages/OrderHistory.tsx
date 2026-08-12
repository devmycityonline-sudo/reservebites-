import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, CarFront, Loader2, Store, UtensilsCrossed } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import OrderSupportDialog, { type OrderSupportContext } from "@/components/orders/OrderSupportDialog";
import { ModeNavLink } from "@/hooks/useModeSwitchGuard";
import { cn } from "@/lib/utils";
import { ORDER_MODE_HUB_PATHS } from "@/lib/orderMode";
import { useOrderStatusLiveUpdates } from "@/hooks/useOrderStatusLiveUpdates";
import { ordersApi } from "@/services/ordersApi";
import type { TakeawayOrder, TakeawayOrderListResponse, TakeawayOrderStatus } from "@/types/order";

import OrderHistoryCard from "./order-history/OrderHistoryCard";
import {
  countOrdersByTab,
  filterOrdersByTab,
  ORDER_HISTORY_TABS,
  type OrderHistoryTab,
} from "./order-history/orderHistoryUtils";

const TRACKABLE_STATUSES = new Set<TakeawayOrderStatus>([
  "accepted",
  "confirmed",
  "preparing",
  "ready",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
]);

const EMPTY_STATE_COPY: Record<
  OrderHistoryTab,
  { title: string; description: string; showExplore?: boolean }
> = {
  all: {
    title: "Hungry?",
    description: "Explore restaurants near you and your first order will show up here.",
    showExplore: true,
  },
  active: {
    title: "No active orders",
    description: "When you place an order, live tracking will appear here while it's on the way.",
    showExplore: true,
  },
  delivered: {
    title: "No delivered orders yet",
    description: "Completed orders will land here so you can reorder your favourites in one tap.",
  },
  cancelled: {
    title: "No cancelled orders",
    description: "Orders you cancel will be listed here for your records.",
  },
};

const exploreModes = [
  { label: "Delivery", to: ORDER_MODE_HUB_PATHS.delivery, icon: Bike },
  { label: "Takeaway", to: ORDER_MODE_HUB_PATHS.takeaway, icon: Store },
  { label: "Dine-in", to: ORDER_MODE_HUB_PATHS.dine_in, icon: UtensilsCrossed },
  { label: "Drive-through", to: ORDER_MODE_HUB_PATHS.drive_through, icon: CarFront },
];

type OrderHistoryProps = {
  /** Render without AppLayout for profile sidebar panel. */
  embedded?: boolean;
};

const OrderHistory = ({ embedded = false }: OrderHistoryProps) => {
  const queryClient = useQueryClient();
  const [pollInterval, setPollInterval] = useState<number | false>(30_000);
  const [supportOrder, setSupportOrder] = useState<OrderSupportContext | null>(null);
  const [activeTab, setActiveTab] = useState<OrderHistoryTab>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => ordersApi.myOrders({ page_size: 50 }),
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: pollInterval,
  });

  const orders = data?.results ?? [];
  const tabCounts = useMemo(() => countOrdersByTab(orders), [orders]);
  const filteredOrders = useMemo(
    () => filterOrdersByTab(orders, activeTab),
    [orders, activeTab],
  );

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

  const emptyCopy = EMPTY_STATE_COPY[activeTab];

  const content = (
    <>
      <PageContainer
        className={cn(
          "bg-gradient-to-b from-orange-50/40 via-white to-white py-6 sm:py-8",
          embedded && "bg-transparent px-0 py-0 sm:py-0",
        )}
      >
        <div className={cn("mx-auto w-full max-w-3xl", embedded && "max-w-none")}>
          <header className="mb-5 sm:mb-6">
            <h1 className="font-heading text-2xl font-bold text-gray-900 sm:text-3xl">My Orders</h1>
            <p className="mt-1 text-sm text-gray-500">
              Track live orders, reorder favourites, and see your history in one place.
            </p>
          </header>

          {!isLoading && orders.length > 0 ? (
            <div
              className="mb-5 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="tablist"
              aria-label="Filter orders"
            >
              {ORDER_HISTORY_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28] focus-visible:ring-offset-2",
                      selected
                        ? "border-[#f05a28] bg-[#f05a28] text-white shadow-sm"
                        : "border-gray-200 bg-white text-gray-600 hover:border-orange-200 hover:text-gray-900",
                    )}
                  >
                    {tab.label}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-bold",
                        selected ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600",
                      )}
                    >
                      {tabCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center justify-center py-24" role="status" aria-live="polite">
              <Loader2 className="h-9 w-9 animate-spin text-muted-foreground" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center shadow-sm sm:px-10 sm:py-16">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 to-orange-50 text-3xl">
                🍽️
              </div>
              <p className="font-heading text-xl font-bold text-gray-900">{emptyCopy.title}</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">
                {emptyCopy.description}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {exploreModes.map((mode) => (
                  <ModeNavLink
                    key={mode.to}
                    to={mode.to}
                    className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-[#f05a28] hover:text-[#f05a28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28] focus-visible:ring-offset-2"
                  >
                    <mode.icon className="h-4 w-4" aria-hidden />
                    {mode.label}
                  </ModeNavLink>
                ))}
              </div>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-14 text-center shadow-sm">
              <p className="font-heading text-lg font-bold text-gray-900">{emptyCopy.title}</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">{emptyCopy.description}</p>
              {emptyCopy.showExplore ? (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {exploreModes.map((mode) => (
                    <ModeNavLink
                      key={mode.to}
                      to={mode.to}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#f05a28] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d94f21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28] focus-visible:ring-offset-2"
                    >
                      <mode.icon className="h-4 w-4" aria-hidden />
                      {mode.label}
                    </ModeNavLink>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => (
                <OrderHistoryCard
                  key={order.id}
                  order={order}
                  onSupport={(entry) =>
                    setSupportOrder({
                      id: entry.id,
                      order_number: entry.order_number,
                      restaurant_name: entry.restaurant_name,
                      total_amount: entry.total_amount,
                    })
                  }
                  onReviewed={handleReviewed}
                />
              ))}
            </div>
          )}
        </div>
      </PageContainer>

      {supportOrder ? (
        <OrderSupportDialog
          order={supportOrder}
          open
          onOpenChange={(open) => {
            if (!open) setSupportOrder(null);
          }}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ["customer-support-tickets"] });
          }}
        />
      ) : null}
    </>
  );

  if (embedded) return content;

  return <AppLayout>{content}</AppLayout>;
};

export default OrderHistory;
