import { formatDistanceToNow } from "date-fns";
import { Inbox, Loader2 } from "lucide-react";

import { getEstimatedReadyLabel } from "@/components/live-orders/liveOrderKdsUtils";
import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TakeawayOrder } from "@/types/order";

import {
  formatStaffCurrency,
  getOrderChannelBadge,
  getOrderTypeTag,
  getOrderTypeTagClass,
  getTokenOrOrderLabel,
  kdsActionLabelForOrder,
  kdsNextStatusForOrder,
  kdsRequiresPrepMinutes,
  staffKdsColumns,
  type StaffKdsColumnKey,
} from "./staffKdsUtils";

type StaffKdsKanbanViewProps = {
  ordersByColumn: Record<StaffKdsColumnKey, TakeawayOrder[]>;
  busyOrderId: number | null;
  prepState: OrderAcceptPrepState;
  onSelectPrepPreset: (orderId: number, minutes: number) => void;
  onSelectPrepCustom: (orderId: number) => void;
  onPrepCustomChange: (orderId: number, value: string) => void;
  onAdvance: (order: TakeawayOrder) => void;
  onSelectOrder: (order: TakeawayOrder) => void;
};

const StaffKdsKanbanView = ({
  ordersByColumn,
  busyOrderId,
  prepState,
  onSelectPrepPreset,
  onSelectPrepCustom,
  onPrepCustomChange,
  onAdvance,
  onSelectOrder,
}: StaffKdsKanbanViewProps) => {
  return (
    <div className="flex h-full min-h-0 gap-3 overflow-x-auto pb-1">
      {staffKdsColumns.map((column) => {
        const orders = ordersByColumn[column.key] ?? [];

        return (
          <section
            key={column.key}
            className="flex min-w-[220px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-[#F8F8F6]"
          >
            <header
              className={cn(
                "border-b border-slate-200/60 border-l-[3px] px-3 py-2.5",
                column.border,
                column.headerBg,
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className={cn("text-sm font-bold", column.headerText)}>{column.title}</p>
                  <p className={cn("text-[11px] opacity-80", column.headerText)}>{column.hint}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold",
                    column.badge,
                  )}
                >
                  {orders.length}
                </span>
              </div>
            </header>

            <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
              {orders.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-slate-400">
                  <Inbox className="mb-2 h-6 w-6" />
                  <p className="text-xs">No orders</p>
                </div>
              ) : (
                orders.map((order) => {
                  const channelBadge = getOrderChannelBadge(order);
                  const readyLabel = getEstimatedReadyLabel(order);
                  const isBusy = busyOrderId === order.id;
                  const nextStatus = kdsNextStatusForOrder(order);
                  const actionLabel = kdsActionLabelForOrder(order);
                  const needsPrep = kdsRequiresPrepMinutes(order);

                  return (
                    <article
                      key={order.id}
                      className={cn(
                        "flex flex-col rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]",
                        column.border,
                        "border-l-[3px]",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order)}
                        className="px-3 py-2.5 text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] font-bold text-slate-900">
                            {getTokenOrOrderLabel(order)}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "shrink-0 text-[10px] font-semibold",
                              getOrderTypeTagClass(order),
                            )}
                          >
                            {channelBadge}
                          </Badge>
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="text-xs text-slate-500">
                            {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px] font-medium", getOrderTypeTagClass(order))}
                          >
                            {getOrderTypeTag(order)}
                          </Badge>
                        </div>

                        {readyLabel ? (
                          <p className="mt-2 rounded-md bg-orange-50 px-2 py-1 text-[11px] font-medium text-[#f05a28]">
                            {readyLabel}
                          </p>
                        ) : null}

                        <div className="my-2 border-t border-slate-100" />

                        <ul className="space-y-0.5">
                          {order.items.map((item) => (
                            <li key={item.id} className="text-xs text-slate-700">
                              <span className="font-bold text-slate-900">{item.quantity}×</span>{" "}
                              {item.menu_item_name}
                            </li>
                          ))}
                        </ul>

                        <div className="mt-2 flex items-center justify-between">
                          <p className="text-sm font-bold text-slate-900">
                            {formatStaffCurrency(order.total_amount)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </button>

                      {nextStatus ? (
                        <div className="space-y-2 border-t border-slate-100 px-3 py-2">
                          {needsPrep ? (
                            <OrderAcceptPrepSelector
                              orderId={order.id}
                              state={prepState}
                              onSelectPreset={onSelectPrepPreset}
                              onSelectCustom={onSelectPrepCustom}
                              onCustomChange={onPrepCustomChange}
                            />
                          ) : null}
                          <Button
                            size="sm"
                            variant={column.actionVariant === "ghost" ? "outline" : "default"}
                            className={cn(
                              "h-8 w-full rounded-lg text-xs font-semibold",
                              column.actionClass,
                            )}
                            disabled={
                              isBusy || (needsPrep && !resolveAcceptPrepMinutes(order.id, prepState))
                            }
                            onClick={() => onAdvance(order)}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              actionLabel
                            )}
                          </Button>
                        </div>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default StaffKdsKanbanView;
