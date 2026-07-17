import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow, isFuture, isToday, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { Link } from "react-router-dom";

import {
  formatCurrency,
  getTableStatusBadge,
  isCancelledOrder,
  serviceTypeBadgeClass,
  serviceTypeLabel,
} from "@/components/live-orders/liveOrderKdsUtils";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBranchContext } from "@/hooks/useBranchContext";
import { cn } from "@/lib/utils";
import { liveOrdersApi } from "@/services/liveOrdersApi";
import type { TakeawayOrder } from "@/types/order";

type TimeFilter = "all" | "active" | "upcoming" | "past";

const ACTIVE_STATUSES = new Set([
  "pending",
  "accepted",
  "confirmed",
  "preparing",
  "ready",
  "ready_for_pickup",
  "out_for_delivery",
]);

const PAST_STATUSES = new Set([
  "picked_up",
  "delivered",
  "completed",
  "cancelled",
  "rejected",
]);

const TIME_FILTERS: { key: TimeFilter; label: string; hint: string }[] = [
  { key: "all", label: "All", hint: "Every order for this branch" },
  { key: "active", label: "Active", hint: "In progress right now" },
  { key: "upcoming", label: "Upcoming", hint: "Scheduled ahead" },
  { key: "past", label: "Past", hint: "Completed or cancelled" },
];

const isUpcomingOrder = (order: TakeawayOrder) => {
  if (PAST_STATUSES.has(order.status)) return false;
  const scheduled = order.scheduled_pickup_time;
  if (scheduled && isFuture(parseISO(scheduled))) return true;
  const readyAt = order.estimated_ready_at || order.estimated_ready_time;
  if (readyAt && isFuture(parseISO(readyAt)) && order.status === "pending") return true;
  return false;
};

const isActiveOrder = (order: TakeawayOrder) =>
  ACTIVE_STATUSES.has(order.status) && !isUpcomingOrder(order);

const isPastOrder = (order: TakeawayOrder) =>
  PAST_STATUSES.has(order.status) ||
  (!ACTIVE_STATUSES.has(order.status) && !isUpcomingOrder(order));

const matchesTimeFilter = (order: TakeawayOrder, filter: TimeFilter) => {
  if (filter === "all") return true;
  if (filter === "active") return isActiveOrder(order);
  if (filter === "upcoming") return isUpcomingOrder(order);
  if (filter === "past") return isPastOrder(order);
  return true;
};

const formatItemsCell = (order: TakeawayOrder) => {
  if (!order.items.length) return "—";
  const first = order.items[0];
  const firstLabel = first.variant_name
    ? `${first.menu_item_name} (${first.variant_name})`
    : first.menu_item_name;
  if (order.items.length === 1) return `${first.quantity}× ${firstLabel}`;
  return `${first.quantity}× ${firstLabel} + ${order.items.length - 1} more`;
};

const OwnerAllOrders = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<TakeawayOrder | null>(null);

  useRegisterPanelPageSearch({
    placeholder: "Search order #, customer…",
    value: search,
    onChange: setSearch,
  });

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["owner-all-orders", restaurantId, branchId, page, search],
    queryFn: () =>
      liveOrdersApi.list(restaurantId!, branchId!, {
        search: search.trim() || undefined,
        page,
        page_size: 50,
      }),
    enabled: Boolean(restaurantId && branchId),
    keepPreviousData: true,
  });

  const filteredOrders = useMemo(() => {
    const rows = data?.results ?? [];
    return rows.filter((order) => matchesTimeFilter(order, timeFilter));
  }, [data?.results, timeFilter]);

  const totalPages = data?.total_pages ?? 1;

  if (!restaurantId || !branchId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border bg-white p-8 text-center text-slate-600">
          Select a restaurant and branch from the panel to view orders.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="flex h-[calc(100vh-4.5rem)] min-h-0 flex-col gap-3">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">All Orders</h1>
            <p className="text-sm text-slate-500">
              Past, active, and upcoming delivery, takeaway & drive-through orders
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="rounded-lg">
            <Link to="/restaurant-panel/orders">Open Live Orders</Link>
          </Button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {TIME_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              title={filter.hint}
              onClick={() => setTimeFilter(filter.key)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                timeFilter === filter.key
                  ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-orange-200",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-md shrink-0">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search order #, customer..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl pl-9"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
          {isLoading ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : (
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[152px]" />
                <col className="w-[124px]" />
                <col />
                <col className="w-[110px]" />
                <col className="w-[22%]" />
                <col className="w-[80px]" />
                <col className="w-[108px]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr className="border-b border-slate-200">
                  {["Order #", "Type", "Customer", "When", "Items", "Total", "Status"].map((col) => (
                    <th
                      key={col}
                      className={cn(
                        "py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500",
                        col === "Order #" && "pl-4 pr-3",
                        col === "Type" && "pl-2 pr-3",
                        col !== "Order #" && col !== "Type" && "px-3",
                        col === "Total" && "text-right",
                      )}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                      No orders in this view
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order, rowIndex) => {
                    const statusBadge = getTableStatusBadge(order);
                    const cancelled = isCancelledOrder(order);
                    const whenLabel = order.scheduled_pickup_time
                      ? format(parseISO(order.scheduled_pickup_time), "MMM d, h:mm a")
                      : formatDistanceToNow(new Date(order.created_at), { addSuffix: true });

                    return (
                      <tr
                        key={order.id}
                        className={cn(
                          "h-12 border-b border-slate-100 hover:bg-orange-50/20",
                          rowIndex % 2 === 0 ? "bg-white" : "bg-slate-50/80",
                          cancelled && "bg-red-50/50",
                        )}
                      >
                        <td className="pl-4 pr-3">
                          <button
                            type="button"
                            onClick={() => setSelected(order)}
                            className="block max-w-full truncate text-left font-bold text-slate-900 hover:text-[#f05a28]"
                          >
                            #{order.order_number}
                          </button>
                        </td>
                        <td className="pl-2 pr-3">
                          <Badge className={cn("border text-[10px]", serviceTypeBadgeClass(order.service_type))}>
                            {serviceTypeLabel(order.service_type)}
                          </Badge>
                        </td>
                        <td className="truncate px-3 font-medium text-slate-800">
                          {order.customer_name}
                        </td>
                        <td className="px-3 text-xs text-slate-500">
                          <span className="block truncate" title={whenLabel}>
                            {order.scheduled_pickup_time && !isToday(parseISO(order.scheduled_pickup_time))
                              ? whenLabel
                              : whenLabel}
                          </span>
                        </td>
                        <td className="truncate px-3 text-xs text-slate-600">
                          {formatItemsCell(order)}
                        </td>
                        <td className="px-3 text-right font-bold tabular-nums">
                          {formatCurrency(order.total_amount)}
                        </td>
                        <td className="px-3">
                          <Badge className={cn("border text-[10px]", statusBadge.className)}>
                            {statusBadge.label}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 text-sm text-slate-600">
          <span>
            {isFetching ? "Refreshing…" : `${data?.count ?? 0} total orders`}
            {timeFilter !== "all" ? ` · ${filteredOrders.length} shown` : ""}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          {selected ? (
            <>
              <SheetHeader>
                <SheetTitle>Order #{selected.order_number}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge className={cn("border", serviceTypeBadgeClass(selected.service_type))}>
                    {serviceTypeLabel(selected.service_type)}
                  </Badge>
                  <Badge className={cn("border", getTableStatusBadge(selected).className)}>
                    {getTableStatusBadge(selected).label}
                  </Badge>
                </div>
                <p>
                  <span className="text-slate-500">Customer:</span> {selected.customer_name}
                </p>
                <p>
                  <span className="text-slate-500">Placed:</span>{" "}
                  {format(new Date(selected.created_at), "MMM d, yyyy h:mm a")}
                </p>
                {selected.scheduled_pickup_time ? (
                  <p>
                    <span className="text-slate-500">Scheduled:</span>{" "}
                    {format(parseISO(selected.scheduled_pickup_time), "MMM d, yyyy h:mm a")}
                  </p>
                ) : null}
                <ul className="divide-y rounded-lg border">
                  {selected.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2 px-3 py-2">
                      <span>
                        {item.quantity}× {item.menu_item_name}
                      </span>
                      <span>{formatCurrency(item.item_total)}</span>
                    </li>
                  ))}
                </ul>
                <p className="font-bold text-[#f05a28]">
                  Total {formatCurrency(selected.total_amount)}
                </p>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </OwnerPanelLayout>
  );
};

export default OwnerAllOrders;
