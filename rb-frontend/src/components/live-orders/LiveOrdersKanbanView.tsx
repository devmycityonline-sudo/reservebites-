import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { AlertTriangle, ChevronDown, UserRound } from "lucide-react";

import { getOrderStatusDisplay } from "@/components/orders/orderStatusUtils";
import StatusPill from "@/components/panel/StatusPill";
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
  isStaleNewOrder,
  kdsQueues,
  orderStatusTone,
  serviceTypeLabel,
  serviceTypeStatusTone,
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

type KanbanOrderCardProps = {
  order: TakeawayOrder;
  queueKey: KdsQueueKey;
  expanded: boolean;
  onToggleExpanded: () => void;
  updatingId: number | null;
  prepState: OrderAcceptPrepState;
  onSelectPrepPreset: (orderId: number, minutes: number) => void;
  onSelectPrepCustom: (orderId: number) => void;
  onPrepCustomChange: (orderId: number, value: string) => void;
  onStatus: LiveOrdersKanbanViewProps["onStatus"];
  onAdvanceOrder?: LiveOrdersKanbanViewProps["onAdvanceOrder"];
  onDriveThroughAction?: LiveOrdersKanbanViewProps["onDriveThroughAction"];
  onSelectOrder: (order: TakeawayOrder) => void;
};

const queueBorderMap = Object.fromEntries(
  kdsQueues.map((q) => [q.key, q.border]),
) as Record<KdsQueueKey, string>;

/** Single card component — expand only adds height, never width. */
function KanbanOrderCard({
  order,
  queueKey,
  expanded,
  onToggleExpanded,
  updatingId,
  prepState,
  onSelectPrepPreset,
  onSelectPrepCustom,
  onPrepCustomChange,
  onStatus,
  onAdvanceOrder,
  onDriveThroughAction,
  onSelectOrder,
}: KanbanOrderCardProps) {
  const status = getOrderStatusDisplay(order.status);
  const itemLines = formatOrderItemsList(order);
  const cancelled = isCancelledOrder(order);
  const tableLabel = getTableBadgeLabel(order.table_number);
  const readyLabel = getEstimatedReadyLabel(order);
  const stale = isStaleNewOrder(order);

  return (
    <article
      className={cn(
        "box-border w-full min-w-0 max-w-full overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.07)]",
        queueBorderMap[queueKey],
        "border-l-[3px]",
        cancelled && "bg-red-50/40",
        stale && "border-l-red-600 bg-red-50/30 ring-1 ring-red-100",
      )}
    >
      <div className="box-border w-full min-w-0 space-y-2.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectOrder(order)}
            className="min-w-0 flex-1 text-left"
          >
            <p className="truncate text-sm font-bold tabular-nums text-slate-900">
              #{order.order_number}
            </p>
          </button>
          <button
            type="button"
            onClick={onToggleExpanded}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse details" : "Expand details"}
          >
            <ChevronDown
              className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")}
            />
          </button>
        </div>

        {stale ? (
          <div className="flex items-center gap-1.5 rounded-md bg-red-100/80 px-2 py-1 text-[11px] font-semibold text-red-800">
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
            Stale — needs attention
          </div>
        ) : null}

        <ul className="space-y-1.5">
          {itemLines.slice(0, 3).map((line) => (
            <li key={`${line.label}-${line.note ?? ""}`} className="text-xs text-slate-700">
              <div className="flex justify-between gap-2">
                <span className="min-w-0 truncate">
                  <span className="font-semibold text-slate-900">{line.qty}×</span> {line.label}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-slate-500">
                  {formatCurrency(line.total)}
                </span>
              </div>
            </li>
          ))}
          {itemLines.length > 3 ? (
            <li className="text-[11px] text-slate-400">+{itemLines.length - 3} more items</li>
          ) : null}
        </ul>

        {expanded ? (
          <div className="space-y-2 border-t border-slate-100 pt-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-slate-800">
              <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="min-w-0 truncate">{getTakeawayCustomerLabel(order)}</span>
              {tableLabel ? <StatusPill label={tableLabel} tone="slate" /> : null}
            </div>
            <p className="text-[11px] text-slate-500">
              {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill
                label={serviceTypeLabel(order.service_type)}
                tone={serviceTypeStatusTone(order.service_type)}
              />
              <StatusPill label={status.label} tone={orderStatusTone(order.status)} />
            </div>

            {readyLabel ? (
              <p className="rounded-md bg-orange-50 px-2 py-1 text-[11px] font-medium text-[#f05a28]">
                {readyLabel}
              </p>
            ) : null}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2">
              <p className="text-sm font-bold tabular-nums text-slate-900">
                {formatCurrency(order.total_amount)}
              </p>
              <p className="text-[11px] text-slate-400">
                {order.items.length} item{order.items.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {expanded ? (
        <div className="box-border w-full min-w-0 border-t border-slate-100 bg-slate-50/60 px-3 py-2">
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
      ) : null}
    </article>
  );
}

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
    <div className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-x-auto pb-1 sm:grid-cols-2 xl:grid-cols-4 xl:overflow-x-visible">
      {kdsQueues.map((column) => {
        const Icon = column.icon;
        const orders = tabData[column.key] ?? [];

        return (
          <section
            key={column.key}
            className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200/80 bg-[#F8F8F6]"
          >
            <header className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-200/60 px-3">
              <Icon className={cn("h-4 w-4 shrink-0", column.accent)} aria-hidden />
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold leading-none text-slate-800">
                {column.label}
              </h2>
              <span
                className={cn(
                  "inline-flex h-5 min-w-[1.5rem] shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold leading-none",
                  column.badge,
                )}
              >
                {orders.length}
              </span>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden p-2">
              {orders.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-400">No orders</p>
              ) : (
                orders.map((order) => (
                  <KanbanOrderCard
                    key={order.id}
                    order={order}
                    queueKey={column.key}
                    expanded={Boolean(expandedByOrder[order.id])}
                    onToggleExpanded={() => toggleExpanded(order.id)}
                    updatingId={updatingId}
                    prepState={prepState}
                    onSelectPrepPreset={onSelectPrepPreset}
                    onSelectPrepCustom={onSelectPrepCustom}
                    onPrepCustomChange={onPrepCustomChange}
                    onStatus={onStatus}
                    onAdvanceOrder={onAdvanceOrder}
                    onDriveThroughAction={onDriveThroughAction}
                    onSelectOrder={onSelectOrder}
                  />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default LiveOrdersKanbanView;
