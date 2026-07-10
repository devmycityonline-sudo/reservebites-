import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, UserRound } from "lucide-react";

import { getOrderStatusDisplay } from "@/components/orders/orderStatusUtils";
import { Badge } from "@/components/ui/badge";
import { formatOrderItemsList } from "@/lib/orderItems";
import { getTakeawayCustomerLabel } from "@/lib/takeawayQueue";
import { cn } from "@/lib/utils";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

import LiveOrderActionBar from "./LiveOrderActionBar";
import type { OrderAcceptPrepState } from "@/components/orders/OrderAcceptPrepSelector";
import {
  formatCurrency,
  getEstimatedReadyLabel,
  getTableBadgeLabel,
  isCancelledOrder,
  kdsQueues,
  serviceTypeBadgeClass,
  serviceTypeLabel,
  type KdsQueueKey,
} from "./liveOrderKdsUtils";

type LiveOrdersKanbanViewProps = {
  tabData: Record<KdsQueueKey, TakeawayOrder[]>;
  updatingId: number | null;
  prepState: OrderAcceptPrepState;
  onSelectPrepPreset: (orderId: number, minutes: number) => void;
  onSelectPrepCustom: (orderId: number) => void;
  onPrepCustomChange: (orderId: number, value: string) => void;
  onStatus: (
    order: TakeawayOrder,
    status: TakeawayOrderStatus,
    options?: { rejectionReason?: string; prepMinutes?: number },
  ) => void;
  onAdvanceOrder?: (order: TakeawayOrder) => void | Promise<void>;
  onDriveThroughAction?: (
    order: TakeawayOrder,
    action: string,
    prepMinutes?: number,
  ) => void | Promise<void>;
  onSelectOrder: (order: TakeawayOrder) => void;
};

const queueBorderMap = Object.fromEntries(
  kdsQueues.map((q) => [q.key, q.border]),
) as Record<KdsQueueKey, string>;

const LiveOrdersKanbanView = ({
  tabData,
  updatingId,
  prepState,
  onSelectPrepPreset,
  onSelectPrepCustom,
  onPrepCustomChange,
  onStatus,
  onAdvanceOrder,
  onDriveThroughAction,
  onSelectOrder,
}: LiveOrdersKanbanViewProps) => {
  const [expandedByOrder, setExpandedByOrder] = useState<Record<number, boolean>>({});

  const toggleExpanded = (orderId: number) => {
    setExpandedByOrder((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  return (
    <div className="flex h-full min-h-0 gap-3 overflow-x-auto pb-1 lg:overflow-x-visible">
      {kdsQueues.map((column) => {
        const Icon = column.icon;
        const orders = tabData[column.key] ?? [];

        return (
          <section
            key={column.key}
            className="flex min-w-[220px] flex-1 flex-col rounded-xl border border-slate-200/80 bg-[#F8F8F6]"
          >
            <header className="flex items-center justify-between gap-2 border-b border-slate-200/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Icon className={cn("h-4 w-4", column.accent)} />
                <h2 className="text-sm font-semibold text-slate-800">{column.label}</h2>
              </div>
              <span
                className={cn(
                  "inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold",
                  column.badge,
                )}
              >
                {orders.length}
              </span>
            </header>

            <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2 min-h-0">
              {orders.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-400">No orders</p>
              ) : (
                orders.map((order) => {
                  const status = getOrderStatusDisplay(order.status);
                  const itemLines = formatOrderItemsList(order);
                  const cancelled = isCancelledOrder(order);
                  const tableLabel = getTableBadgeLabel(order.table_number);
                  const readyLabel = getEstimatedReadyLabel(order);
                  const expanded = Boolean(expandedByOrder[order.id]);

                  return (
                    <article
                      key={order.id}
                      className={cn(
                        "group overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.07)]",
                        queueBorderMap[column.key],
                        "border-l-[3px]",
                        cancelled && "bg-red-50/40",
                      )}
                    >
                      <div className="px-3.5 py-3">
                        <div className="mb-2.5 flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectOrder(order)}
                            className="min-w-0 text-left"
                          >
                            <p className="text-sm font-bold text-slate-900">#{order.order_number}</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleExpanded(order.id)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                            aria-label={expanded ? "Collapse details" : "Expand details"}
                          >
                            <ChevronDown
                              className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")}
                            />
                          </button>
                        </div>

                        <ul className="space-y-1.5">
                          {itemLines.slice(0, 3).map((line) => (
                            <li key={`${line.label}-${line.note ?? ''}`} className="text-xs text-slate-700">
                              <div className="flex justify-between gap-2">
                                <span className="min-w-0 truncate">
                                  <span className="font-semibold text-slate-900">{line.qty}×</span> {line.label}
                                </span>
                                <span className="shrink-0 tabular-nums text-slate-500">
                                  {formatCurrency(line.total)}
                                </span>
                              </div>
                            </li>
                          ))}
                          {itemLines.length > 3 ? (
                            <li className="text-[11px] text-slate-400">+{itemLines.length - 3} more items</li>
                          ) : null}
                        </ul>

                        <div
                          className={cn(
                            "mt-0 max-h-0 overflow-hidden opacity-0 transition-all duration-200",
                            (expanded || false) && "mt-3 max-h-[420px] opacity-100",
                            !expanded && "group-hover:mt-3 group-hover:max-h-[420px] group-hover:opacity-100",
                          )}
                        >
                          <div className="space-y-2 border-t border-slate-100 pt-2.5">
                            <div className="mb-0.5 flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-800">
                              <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate">{getTakeawayCustomerLabel(order)}</span>
                              {tableLabel ? (
                                <Badge
                                  variant="outline"
                                  className="border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600"
                                >
                                  {tableLabel}
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-slate-500">
                              {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                className={cn(
                                  "border text-[10px] font-medium",
                                  serviceTypeBadgeClass(order.service_type),
                                )}
                              >
                                {serviceTypeLabel(order.service_type)}
                              </Badge>
                              <Badge className={cn("shrink-0 border text-[10px]", status.className)}>
                                {status.label}
                              </Badge>
                            </div>

                            {readyLabel ? (
                              <p className="rounded-md bg-orange-50 px-2 py-1 text-[11px] font-medium text-[#f05a28]">
                                {readyLabel}
                              </p>
                            ) : null}

                            <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                              <p className="text-sm font-bold text-slate-900">
                                {formatCurrency(order.total_amount)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "max-h-0 overflow-hidden border-t border-slate-100 bg-slate-50/60 opacity-0 transition-all duration-200",
                          expanded && "max-h-56 opacity-100",
                          !expanded && "group-hover:max-h-56 group-hover:opacity-100",
                        )}
                      >
                        <div className="px-3 py-2">
                          <LiveOrderActionBar
                            order={order}
                            updatingId={updatingId}
                            prepState={prepState}
                            onSelectPrepPreset={onSelectPrepPreset}
                            onSelectPrepCustom={onSelectPrepCustom}
                            onPrepCustomChange={onPrepCustomChange}
                            onStatus={onStatus}
                            onAdvanceOrder={onAdvanceOrder}
                            onDriveThroughAction={onDriveThroughAction}
                          />
                        </div>
                      </div>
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

export default LiveOrdersKanbanView;
