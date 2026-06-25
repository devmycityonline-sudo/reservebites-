import { formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";

import { getEstimatedReadyLabel } from "@/components/live-orders/liveOrderKdsUtils";
import PrepTimeInput from "@/components/orders/PrepTimeInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TakeawayOrder } from "@/types/order";

import {
  columnKeyForStatus,
  formatItemsSummary,
  formatStaffCurrency,
  getStaffActionLabel,
  getStatusBadge,
  getOrderTypeTag,
  getOrderTypeTagClass,
  getTableBadgeLabel,
  getTokenOrOrderLabel,
  matchesStaffTableFilter,
  staffKdsColumns,
  type StaffKdsTableFilter,
} from "./staffKdsUtils";

const TABLE_FILTERS: { key: StaffKdsTableFilter; label: string }[] = [
  { key: "all", label: "All" },
  ...staffKdsColumns.map((c) => ({ key: c.key as StaffKdsTableFilter, label: c.title })),
];

const FILTER_ACTIVE: Record<StaffKdsTableFilter, string> = {
  all: "border-orange-500 bg-orange-500 text-white",
  pending: "border-slate-400 bg-slate-500 text-white",
  accepted: "border-blue-500 bg-blue-600 text-white",
  preparing: "border-amber-500 bg-amber-500 text-white",
  ready: "border-green-500 bg-green-600 text-white",
};

type StaffKdsTableViewProps = {
  orders: TakeawayOrder[];
  statusFilter: StaffKdsTableFilter;
  onStatusFilterChange: (filter: StaffKdsTableFilter) => void;
  busyOrderId: number | null;
  defaultPrepMinutes: number;
  prepByOrder: Record<number, number>;
  onPrepChange: (orderId: number, minutes: number) => void;
  onAdvance: (order: TakeawayOrder) => void;
  onSelectOrder: (order: TakeawayOrder) => void;
};

const StaffKdsTableView = ({
  orders,
  statusFilter,
  onStatusFilterChange,
  busyOrderId,
  defaultPrepMinutes,
  prepByOrder,
  onPrepChange,
  onAdvance,
  onSelectOrder,
}: StaffKdsTableViewProps) => {
  const filtered = orders.filter((order) => matchesStaffTableFilter(order, statusFilter));

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {TABLE_FILTERS.map((filter) => {
          const isActive = statusFilter === filter.key;

          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => onStatusFilterChange(filter.key)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                isActive
                  ? FILTER_ACTIVE[filter.key]
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
              )}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full table-fixed text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr className="border-b border-slate-200">
              {["Token/Order #", "Table", "Time", "Prep", "Items", "Total", "Status", "Action"].map(
                (col) => (
                  <th
                    key={col}
                    className={cn(
                      "px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500",
                      col === "Total" && "text-right",
                      col === "Action" && "w-[110px]",
                      col === "Token/Order #" && "w-[120px]",
                      col === "Table" && "w-[72px]",
                      col === "Time" && "w-[90px]",
                      col === "Status" && "w-[100px]",
                    )}
                  >
                    {col}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-500">
                  No orders match this filter
                </td>
              </tr>
            ) : (
              filtered.map((order, rowIndex) => {
                const colKey = columnKeyForStatus(order.status);
                const statusBadge = getStatusBadge(colKey);
                const actionLabel = getStaffActionLabel(order);
                const column = staffKdsColumns.find((c) => c.key === colKey);
                const tableLabel = getTableBadgeLabel(order.table_number);
                const isBusy = busyOrderId === order.id;
                const hasAction = Boolean(column?.nextStatus);
                const isPending = order.status === "pending";
                const readyLabel = getEstimatedReadyLabel(order);

                return (
                  <tr
                    key={order.id}
                    className={cn(
                      "h-12 border-b border-slate-100 transition-colors hover:bg-orange-50/20",
                      rowIndex % 2 === 0 ? "bg-white" : "bg-slate-50/80",
                    )}
                  >
                    <td className="px-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order)}
                        className="font-mono text-sm font-bold text-slate-900 hover:text-orange-600"
                      >
                        {getTokenOrOrderLabel(order)}
                      </button>
                      <Badge
                        variant="outline"
                        className={cn("mt-1 text-[10px] font-medium", getOrderTypeTagClass(order))}
                      >
                        {getOrderTypeTag(order)}
                      </Badge>
                    </td>
                    <td className="px-3">
                      {tableLabel ? (
                        <Badge
                          variant="outline"
                          className="border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600"
                        >
                          {tableLabel}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 text-xs text-slate-500">
                      {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                    </td>
                    <td className="px-3 text-xs">
                      {readyLabel ? (
                        <span className="font-medium text-[#f05a28]">{readyLabel}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="truncate px-3 text-xs text-slate-600">
                      {formatItemsSummary(order)}
                    </td>
                    <td className="px-3 text-right font-bold tabular-nums text-slate-900">
                      {formatStaffCurrency(order.total_amount)}
                    </td>
                    <td className="px-3">
                      <Badge className={cn("border-0 text-[10px] font-semibold", statusBadge.className)}>
                        {statusBadge.label}
                      </Badge>
                    </td>
                    <td className="px-2">
                      {hasAction ? (
                        <div className="space-y-1.5">
                          {isPending ? (
                            <PrepTimeInput
                              minutes={prepByOrder[order.id] ?? defaultPrepMinutes}
                              onChange={(mins) => onPrepChange(order.id, mins)}
                            />
                          ) : null}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            disabled={isBusy}
                            onClick={() => onAdvance(order)}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              actionLabel
                            )}
                          </Button>
                        </div>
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

export default StaffKdsTableView;
