import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KitchenItemStatus } from "@/types/order";

import {
  buildKdsTableGroups,
  dishMatchesTableFilter,
  getTableBadgeLabel,
  KITCHEN_STATUS_BADGE,
  KITCHEN_STATUS_LABEL,
  kitchenActionLabel,
  nextKitchenStatus,
  staffKdsColumns,
  type ClubbedKdsDish,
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
  orders: import("@/types/order").TakeawayOrder[];
  statusFilter: StaffKdsTableFilter;
  onStatusFilterChange: (filter: StaffKdsTableFilter) => void;
  busyItemKey: string | null;
  onItemStatusAdvance: (dish: ClubbedKdsDish, tableNumber: string) => void;
};

const StaffKdsTableView = ({
  orders,
  statusFilter,
  onStatusFilterChange,
  busyItemKey,
  onItemStatusAdvance,
}: StaffKdsTableViewProps) => {
  const tableGroups = buildKdsTableGroups(orders);

  const visibleGroups = tableGroups
    .map((group) => ({
      ...group,
      dishes: group.dishes.filter((dish) =>
        dishMatchesTableFilter(dish, group.orders, statusFilter),
      ),
    }))
    .filter((group) => group.dishes.length > 0);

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

      <div className="min-h-0 flex-1 space-y-3 overflow-auto rounded-xl border border-slate-200 bg-white p-3">
        {visibleGroups.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No dishes match this filter</p>
        ) : (
          visibleGroups.map((group) => (
            <section
              key={group.tableNumber || "__no_table__"}
              className="overflow-hidden rounded-xl border border-slate-200"
            >
              <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
                <p className="text-sm font-bold text-slate-900">
                  {group.displayLabel ?? getTableBadgeLabel(group.tableNumber) ?? "Table"}
                </p>
                <span className="text-xs text-slate-500">
                  {group.orders.length} order{group.orders.length !== 1 ? "s" : ""}
                </span>
              </header>

              <table className="w-full text-sm">
                <thead className="bg-white">
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2 text-left font-semibold">Dish</th>
                    <th className="w-16 px-3 py-2 text-center font-semibold">Qty</th>
                    <th className="w-28 px-3 py-2 text-left font-semibold">Status</th>
                    <th className="w-32 px-3 py-2 text-left font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {group.dishes.map((dish) => {
                    const nextStatus = nextKitchenStatus(dish.kitchenStatus);
                    const isBusy = busyItemKey === `${group.tableNumber}:${dish.key}`;
                    const hasAction = nextStatus !== null;

                    return (
                      <tr key={dish.key} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">{dish.name}</p>
                          {dish.specialInstructions.length > 0 ? (
                            <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                              {dish.specialInstructions.map((note) => (
                                <li key={note}>• {note}</li>
                              ))}
                            </ul>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold tabular-nums text-slate-900">
                          {dish.quantity}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge
                            className={cn(
                              "border-0 text-[10px] font-semibold",
                              KITCHEN_STATUS_BADGE[dish.kitchenStatus as KitchenItemStatus],
                            )}
                          >
                            {KITCHEN_STATUS_LABEL[dish.kitchenStatus as KitchenItemStatus]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          {hasAction ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              disabled={isBusy}
                              onClick={() => onItemStatusAdvance(dish, group.tableNumber)}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                kitchenActionLabel(dish.kitchenStatus)
                              )}
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))
        )}
      </div>
    </div>
  );
};

export default StaffKdsTableView;
