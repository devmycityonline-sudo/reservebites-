import { formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

import {
  formatCurrency,
  getOrderAction,
  getShortActionLabel,
  getTableBadgeLabel,
  getTableStatusBadge,
  isCancelledOrder,
  matchesTableFilter,
  serviceTypeBadgeClass,
  serviceTypeLabel,
  type KdsQueueKey,
  type TableStatusFilter,
} from "./liveOrderKdsUtils";

const TABLE_FILTERS: { key: TableStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

type LiveOrdersTableViewProps = {
  tabData: Record<KdsQueueKey, TakeawayOrder[]>;
  statusFilter: TableStatusFilter;
  onStatusFilterChange: (filter: TableStatusFilter) => void;
  updatingId: number | null;
  onStatus: (order: TakeawayOrder, status: TakeawayOrderStatus, rejectionReason?: string) => void;
  onSelectOrder: (order: TakeawayOrder) => void;
};

const LiveOrdersTableView = ({
  tabData,
  statusFilter,
  onStatusFilterChange,
  updatingId,
  onStatus,
  onSelectOrder,
}: LiveOrdersTableViewProps) => {
  const allOrders = (Object.values(tabData) as TakeawayOrder[][])
    .flat()
    .filter((order, index, arr) => arr.findIndex((o) => o.id === order.id) === index)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const filteredOrders = allOrders.filter((order) => matchesTableFilter(order, statusFilter));

  const formatItemsCell = (order: TakeawayOrder) => {
    if (!order.items.length) return "—";
    const first = order.items[0];
    const firstLabel = first.variant_name
      ? `${first.menu_item_name} (${first.variant_name})`
      : first.menu_item_name;
    if (order.items.length === 1) return `${first.quantity}× ${firstLabel}`;
    return `${first.quantity}× ${firstLabel} + ${order.items.length - 1} more`;
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {TABLE_FILTERS.map((filter) => (
          <button
            key={filter.key}
            type="button"
            onClick={() => onStatusFilterChange(filter.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              statusFilter === filter.key
                ? "border-[#f05a28] bg-orange-50 text-[#f05a28]"
                : "border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:bg-orange-50/50",
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[152px]" />
            <col className="w-[124px]" />
            <col />
            <col className="w-[96px]" />
            <col className="w-[22%]" />
            <col className="w-[80px]" />
            <col className="w-[108px]" />
            <col className="w-[96px]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr className="border-b border-slate-200">
              {["Order #", "Type", "Customer", "Time", "Items", "Total", "Status", "Action"].map(
                (col) => (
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
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-500">
                  No orders match this filter
                </td>
              </tr>
            ) : (
              filteredOrders.map((order, rowIndex) => {
                const statusBadge = getTableStatusBadge(order);
                const action = getOrderAction(order);
                const cancelled = isCancelledOrder(order);
                const isUpdating = updatingId === order.id;
                const tableLabel = getTableBadgeLabel(order.table_number);

                return (
                  <tr
                    key={order.id}
                    className={cn(
                      "h-12 border-b border-slate-100 transition-colors hover:bg-orange-50/30",
                      rowIndex % 2 === 0 ? "bg-white" : "bg-slate-50/80",
                      cancelled && "bg-red-50/50 hover:bg-red-50/70",
                    )}
                  >
                    <td className="pl-4 pr-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order)}
                        className="block max-w-full truncate text-left font-bold text-slate-900 hover:text-[#f05a28]"
                        title={`#${order.order_number}`}
                      >
                        #{order.order_number}
                      </button>
                    </td>
                    <td className="pl-2 pr-3">
                      <Badge
                        className={cn(
                          "border text-[10px] font-medium",
                          serviceTypeBadgeClass(order.service_type),
                        )}
                      >
                        {serviceTypeLabel(order.service_type)}
                      </Badge>
                    </td>
                    <td className="truncate px-3 font-medium text-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate">{order.customer_name}</span>
                        {tableLabel ? (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600"
                          >
                            {tableLabel}
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 text-xs text-slate-500">
                      {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                    </td>
                    <td className="truncate px-3 text-xs text-slate-600">{formatItemsCell(order)}</td>
                    <td className="px-3 text-right font-bold tabular-nums text-slate-900">
                      {formatCurrency(order.total_amount)}
                    </td>
                    <td className="px-3">
                      <Badge className={cn("border text-[10px]", statusBadge.className)}>
                        {statusBadge.label}
                      </Badge>
                    </td>
                    <td className="px-2">
                      {action === "pending" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs font-semibold text-[#f05a28] hover:bg-orange-50"
                          disabled={isUpdating}
                          onClick={() => onSelectOrder(order)}
                        >
                          Accept
                        </Button>
                      ) : action ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs font-semibold text-[#f05a28] hover:bg-orange-50"
                          disabled={isUpdating}
                          onClick={() => void onStatus(order, action.status)}
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            getShortActionLabel(action)
                          )}
                        </Button>
                      ) : (
                        <span className="block px-2 text-center text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default LiveOrdersTableView;
