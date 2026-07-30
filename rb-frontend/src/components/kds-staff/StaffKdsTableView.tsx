import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KitchenItemStatus } from "@/types/order";

import {
  buildFlatKdsRows,
  getOrderTypeTag,
  getOrderTypeTagClass,
  KITCHEN_STATUS_BADGE,
  KITCHEN_STATUS_LABEL,
  kitchenTableDishAction,
  staffKdsColumns,
  WAITING_FOR_DELIVERY_AGENT_LABEL,
  type ClubbedKdsDish,
  type FlatKdsRow,
  type StaffKdsTableFilter,
} from "./staffKdsUtils";

const TABLE_FILTERS: { key: StaffKdsTableFilter; label: string }[] = [
  { key: "all", label: "All" },
  ...staffKdsColumns.map((c) => ({ key: c.key as StaffKdsTableFilter, label: c.title })),
];

type SortKey = "table" | "dish" | "qty" | "status";
type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string; align?: "right" | "center" }[] = [
  { key: "table", label: "Table / Order" },
  { key: "dish", label: "Dish" },
  { key: "qty", label: "Qty", align: "center" },
  { key: "status", label: "Status" },
];

const getSortValue = (row: FlatKdsRow, key: SortKey): string | number => {
  switch (key) {
    case "table":
      return row.displayLabel.toLowerCase();
    case "dish":
      return row.dish.name.toLowerCase();
    case "qty":
      return row.dish.quantity;
    case "status":
      return row.dish.kitchenStatus;
  }
};

const getRowAccent = (status: KitchenItemStatus) => {
  if (status === "pending") return "border-l-[#f05a28]";
  if (status === "preparing") return "border-l-amber-400";
  if (status === "ready") return "border-l-emerald-500";
  return "border-l-slate-200";
};

type StaffKdsTableViewProps = {
  orders: import("@/types/order").TakeawayOrder[];
  statusFilter: StaffKdsTableFilter;
  onStatusFilterChange: (filter: StaffKdsTableFilter) => void;
  busyItemKey: string | null;
  onItemStatusAdvance: (dish: ClubbedKdsDish, tableNumber: string) => void;
  onSelectOrder: (order: import("@/types/order").TakeawayOrder) => void;
  search?: string;
};

const StaffKdsTableView = ({
  orders,
  statusFilter,
  onStatusFilterChange,
  busyItemKey,
  onItemStatusAdvance,
  onSelectOrder,
  search = "",
}: StaffKdsTableViewProps) => {
  const [sortKey, setSortKey] = useState<SortKey>("table");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const flatRows = useMemo(() => {
    const term = search.toLowerCase().trim();
    let rows = buildFlatKdsRows(orders, statusFilter);
    if (term) {
      rows = rows.filter((row) => {
        const dishName = row.dish.name.toLowerCase();
        const orderHit = row.orders.some(
          (order) =>
            order.order_number.toLowerCase().includes(term) ||
            (order.table_number ?? "").toLowerCase().includes(term) ||
            String(order.token_number ?? "").includes(term),
        );
        return dishName.includes(term) || orderHit || row.displayLabel.toLowerCase().includes(term);
      });
    }
    return [...rows].sort((a, b) => {
      const aVal = getSortValue(a, sortKey);
      const bVal = getSortValue(b, sortKey);
      const cmp =
        typeof aVal === "number" && typeof bVal === "number"
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [orders, statusFilter, sortKey, sortDir, search]);

  const filterCounts = useMemo(() => {
    const allRows = buildFlatKdsRows(orders, "all");
    const counts: Record<StaffKdsTableFilter, number> = {
      all: allRows.length,
      pending: 0,
      accepted: 0,
      preparing: 0,
      ready: 0,
    };
    for (const filter of TABLE_FILTERS) {
      if (filter.key === "all") continue;
      counts[filter.key] = buildFlatKdsRows(orders, filter.key).length;
    }
    return counts;
  }, [orders]);

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#f05a28]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#f05a28]" />
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-orange-100/80 bg-white shadow-sm ring-1 ring-slate-900/[0.03]">
      {/* Compact status filter bar */}
      <div className="flex shrink-0 overflow-hidden border-b border-orange-100/60">
        {TABLE_FILTERS.map((filter, index) => {
          const isActive = statusFilter === filter.key;
          const count = filterCounts[filter.key];
          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => onStatusFilterChange(filter.key)}
              className={cn(
                "flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2 py-2 transition-colors sm:gap-2 sm:px-3",
                index > 0 && "border-l border-slate-200",
                isActive ? "bg-orange-50" : "hover:bg-slate-50",
                filter.key === "pending" && !isActive && count > 0 && "bg-orange-50/40",
              )}
            >
              <span
                className={cn(
                  "truncate text-xs font-medium",
                  isActive || (filter.key === "pending" && count > 0)
                    ? "text-[#f05a28]"
                    : "text-slate-600",
                )}
              >
                {filter.label}
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-bold tabular-nums",
                  isActive || (filter.key === "pending" && count > 0)
                    ? "text-[#f05a28]"
                    : "text-slate-800",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="sticky top-0 z-10 bg-gradient-to-r from-slate-50 via-orange-50/30 to-slate-50">
            <tr className="border-b border-orange-100/70">
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "h-8 px-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500",
                    col.align === "center" && "text-center",
                    col.align === "right" && "text-right",
                    col.key === "table" && "pl-4",
                    sortKey === col.key && "text-[#f05a28]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleSort(col.key)}
                    className={cn(
                      "inline-flex items-center gap-1 transition-colors hover:text-[#f05a28]",
                      col.align === "center" && "mx-auto",
                      sortKey === col.key && "text-[#f05a28]",
                    )}
                  >
                    {col.label}
                    <SortIcon column={col.key} />
                  </button>
                </th>
              ))}
              <th className="h-8 w-[100px] px-2 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {flatRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-slate-500">No dishes match this filter</p>
                  <p className="mt-1 text-xs text-slate-400">Try another status or clear your search</p>
                </td>
              </tr>
            ) : (
              flatRows.map((row, rowIndex) => {
                const { dish, tableNumber, displayLabel, orders: groupOrders } = row;
                const rowAction = kitchenTableDishAction(dish, groupOrders);
                const isBusy = busyItemKey === `${tableNumber}:${dish.key}`;
                const showItemAction = rowAction?.kind === "advance";
                const typeTag = getOrderTypeTag(groupOrders[0]);
                const typeClass = getOrderTypeTagClass(groupOrders[0]);
                const orderToOpen =
                  groupOrders.find((order) =>
                    order.items.some((item) => item.id === dish.representativeItemId),
                  ) ?? groupOrders[0];

                return (
                  <tr
                    key={row.key}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open order ${orderToOpen?.order_number ?? displayLabel}`}
                    onClick={() => {
                      if (orderToOpen) onSelectOrder(orderToOpen);
                    }}
                    onKeyDown={(event) => {
                      if (!orderToOpen) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelectOrder(orderToOpen);
                      }
                    }}
                    className={cn(
                      "group h-11 cursor-pointer border-b border-slate-100/80 border-l-[3px]",
                      getRowAccent(dish.kitchenStatus),
                      rowIndex % 2 === 1 && "bg-slate-50/50",
                      dish.kitchenStatus === "pending" && "bg-gradient-to-r from-orange-50/40 to-white",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f05a28]/40",
                    )}
                  >
                    <td className="max-w-[200px] pl-3 pr-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-800">{displayLabel}</span>
                        <Badge
                          className={cn(
                            "shrink-0 border px-1.5 py-0 text-[9px] font-semibold",
                            typeClass,
                          )}
                        >
                          {typeTag}
                        </Badge>
                      </div>
                    </td>
                    <td className="max-w-[240px] px-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900">{dish.name}</span>
                        {dish.specialInstructions.length > 0 ? (
                          <span
                            className="shrink-0 max-w-[120px] truncate text-[10px] italic text-slate-400"
                            title={dish.specialInstructions.join("; ")}
                          >
                            · {dish.specialInstructions.join(" · ")}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2 text-center">
                      <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-md bg-slate-100/80 px-1.5 py-0.5 text-xs font-bold tabular-nums text-slate-700">
                        {dish.quantity}
                      </span>
                    </td>
                    <td className="px-2">
                      <Badge
                        className={cn(
                          "border-0 px-2 py-0.5 text-[10px] font-semibold shadow-sm",
                          KITCHEN_STATUS_BADGE[dish.kitchenStatus as KitchenItemStatus],
                        )}
                      >
                        {KITCHEN_STATUS_LABEL[dish.kitchenStatus as KitchenItemStatus]}
                      </Badge>
                    </td>
                    <td className="px-2">
                      {showItemAction ? (
                        <Button
                          size="sm"
                          className={cn(
                            "h-7 min-w-[5.5rem] rounded-md px-2.5 text-[11px] font-bold shadow-sm",
                            dish.kitchenStatus === "pending"
                              ? "bg-[#f05a28] text-white hover:bg-[#d94f21]"
                              : dish.kitchenStatus === "ready"
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-orange-200 bg-orange-50/50 text-[#f05a28] hover:border-orange-300 hover:bg-orange-100",
                          )}
                          variant={dish.kitchenStatus === "pending" || dish.kitchenStatus === "ready" ? "default" : "outline"}
                          disabled={isBusy}
                          onClick={(event) => {
                            event.stopPropagation();
                            onItemStatusAdvance(dish, tableNumber);
                          }}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            rowAction.label
                          )}
                        </Button>
                      ) : rowAction?.kind === "waiting_agent" ? (
                        <span className="block max-w-[7.5rem] px-1 text-center text-[11px] leading-tight text-slate-500">
                          {WAITING_FOR_DELIVERY_AGENT_LABEL}
                        </span>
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

export default StaffKdsTableView;
