import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getTakeawayCustomerLabel } from "@/lib/takeawayQueue";
import { cn } from "@/lib/utils";
import type { TakeawayOrder } from "@/types/order";

import {
  formatCurrency,
  getOrderAction,
  getShortActionLabel,
  getTableBadgeLabel,
  getTableStatusBadge,
  isCancelledOrder,
  matchesTableFilter,
  WAITING_FOR_DELIVERY_AGENT_LABEL,
  type KdsQueueKey,
  type TableStatusFilter,
} from "./liveOrderKdsUtils";

type SortKey = "order_number" | "customer" | "items" | "total" | "status" | "time";
type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string; align?: "right" }[] = [
  { key: "order_number", label: "Order #" },
  { key: "customer", label: "Customer" },
  { key: "items", label: "Items", align: "right" },
  { key: "total", label: "Total", align: "right" },
  { key: "status", label: "Status" },
  { key: "time", label: "Time" },
];

type LiveOrdersTableViewProps = {
  tabData: Record<KdsQueueKey, TakeawayOrder[]>;
  statusFilter: TableStatusFilter;
  updatingId: number | null;
  onAdvanceOrder: (order: TakeawayOrder) => void | Promise<void>;
  onSelectOrder: (order: TakeawayOrder) => void;
};

const getSortValue = (order: TakeawayOrder, key: SortKey): string | number => {
  switch (key) {
    case "order_number":
      return order.order_number;
    case "customer":
      return getTakeawayCustomerLabel(order).toLowerCase();
    case "items":
      return order.items.length;
    case "total":
      return parseFloat(order.total_amount) || 0;
    case "status":
      return order.status;
    case "time":
      return new Date(order.created_at).getTime();
  }
};

const getRowAccent = (order: TakeawayOrder) => {
  if (isCancelledOrder(order)) return "border-l-red-400";
  if (order.status === "pending") return "border-l-[#f05a28]";
  if (["confirmed", "accepted", "preparing"].includes(order.status)) return "border-l-amber-400";
  if (["ready", "ready_for_pickup"].includes(order.status)) return "border-l-emerald-500";
  return "border-l-slate-200";
};

const getRowHover = (order: TakeawayOrder) => {
  if (isCancelledOrder(order)) return "hover:bg-red-50/80";
  if (order.status === "pending") return "hover:bg-orange-50/70";
  if (["ready", "ready_for_pickup"].includes(order.status)) return "hover:bg-emerald-50/50";
  return "hover:bg-orange-50/40";
};

const LiveOrdersTableView = ({
  tabData,
  statusFilter,
  updatingId,
  onAdvanceOrder,
  onSelectOrder,
}: LiveOrdersTableViewProps) => {
  const [sortKey, setSortKey] = useState<SortKey>("time");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "time" ? "desc" : "asc");
    }
  };

  const filteredOrders = useMemo(() => {
    const allOrders = (Object.values(tabData) as TakeawayOrder[][])
      .flat()
      .filter((order, index, arr) => arr.findIndex((o) => o.id === order.id) === index)
      .filter((order) => matchesTableFilter(order, statusFilter));

    return [...allOrders].sort((a, b) => {
      const aVal = getSortValue(a, sortKey);
      const bVal = getSortValue(b, sortKey);
      const cmp =
        typeof aVal === "number" && typeof bVal === "number"
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [tabData, statusFilter, sortKey, sortDir]);

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#f05a28]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#f05a28]" />
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-orange-100/80 bg-white shadow-sm ring-1 ring-slate-900/[0.03]">
      {filteredOrders.length > 0 ? (
        <div className="flex items-center justify-between border-b border-orange-100/60 bg-gradient-to-r from-orange-50/90 via-white to-slate-50/80 px-4 py-1.5">
          <p className="text-xs font-medium text-slate-500">
            <span className="font-bold text-[#f05a28]">{filteredOrders.length}</span>
            {" order"}
            {filteredOrders.length !== 1 ? "s" : ""}
            {statusFilter !== "all" ? (
              <span className="text-slate-400">
                {" · "}
                {statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}
              </span>
            ) : null}
          </p>
        </div>
      ) : null}

      <div className="min-h-0 overflow-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 z-10 bg-gradient-to-r from-slate-50 via-orange-50/30 to-slate-50">
            <tr className="border-b border-orange-100/70">
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "h-9 px-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500",
                    col.align === "right" && "text-right",
                    col.key === "order_number" && "pl-4",
                    sortKey === col.key && "text-[#d94f21]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleSort(col.key)}
                    className={cn(
                      "inline-flex items-center gap-1 transition-colors hover:text-[#f05a28]",
                      col.align === "right" && "ml-auto",
                      sortKey === col.key && "text-[#f05a28]",
                    )}
                  >
                    {col.label}
                    <SortIcon column={col.key} />
                  </button>
                </th>
              ))}
              <th className="h-9 w-[96px] px-2 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-slate-500">No orders match this filter</p>
                  <p className="mt-1 text-xs text-slate-400">Try another status or clear your search</p>
                </td>
              </tr>
            ) : (
              filteredOrders.map((order, rowIndex) => {
                const statusBadge = getTableStatusBadge(order);
                const action = getOrderAction(order);
                const cancelled = isCancelledOrder(order);
                const isPending = order.status === "pending";
                const isUpdating = updatingId === order.id;
                const tableLabel = getTableBadgeLabel(order.table_number);
                const itemCount = order.items.length;

                return (
                  <tr
                    key={order.id}
                    className={cn(
                      "group h-11 border-b border-slate-100/80 border-l-[3px] transition-all duration-150",
                      getRowAccent(order),
                      getRowHover(order),
                      rowIndex % 2 === 1 && !cancelled && !isPending && "bg-slate-50/40",
                      isPending && "bg-gradient-to-r from-orange-50/50 to-white",
                      cancelled && "bg-red-50/40",
                    )}
                  >
                    <td className="pl-3 pr-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order)}
                        className="truncate text-left text-sm font-bold text-slate-800 transition-colors group-hover:text-[#f05a28]"
                        title={`#${order.order_number}`}
                      >
                        #{order.order_number}
                      </button>
                    </td>
                    <td className="max-w-[180px] truncate px-3 text-sm font-medium text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate">{getTakeawayCustomerLabel(order)}</span>
                        {tableLabel ? (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-violet-200 bg-violet-50 px-1.5 py-0 text-[10px] font-semibold text-violet-700"
                          >
                            {tableLabel}
                          </Badge>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-3 text-right">
                      <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-md bg-slate-100/80 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                        {itemCount}
                      </span>
                    </td>
                    <td className="px-3 text-right text-sm font-bold tabular-nums text-[#f05a28]">
                      {formatCurrency(order.total_amount)}
                    </td>
                    <td className="px-3">
                      <Badge
                        className={cn(
                          "border px-2 py-0.5 text-[10px] font-semibold shadow-sm",
                          statusBadge.className,
                        )}
                      >
                        {statusBadge.label}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 text-xs text-slate-400">
                      {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                    </td>
                    <td className="px-2">
                      {action === "pending" ? (
                        <Button
                          size="sm"
                          className="h-7 rounded-md bg-[#f05a28] px-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#d94f21]"
                          disabled={isUpdating}
                          onClick={() => onSelectOrder(order)}
                        >
                          Accept
                        </Button>
                      ) : action === "waiting_agent" ? (
                        <span className="block max-w-[7.5rem] px-1 text-center text-[11px] leading-tight text-slate-500">
                          {WAITING_FOR_DELIVERY_AGENT_LABEL}
                        </span>
                      ) : action ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 rounded-md border-orange-200 bg-orange-50/50 px-2.5 text-xs font-semibold text-[#f05a28] hover:border-orange-300 hover:bg-orange-100"
                          disabled={isUpdating}
                          onClick={() => void onAdvanceOrder(order)}
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            getShortActionLabel(action)
                          )}
                        </Button>
                      ) : (
                        <span className="block px-2 text-center text-xs text-slate-300">—</span>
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
