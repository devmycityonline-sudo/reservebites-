import { useEffect, useMemo, useState } from "react";
import { Inbox, Loader2 } from "lucide-react";

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KdsQueueOrder } from "@/types/order";

import {
  boardCardActionForOrder,
  boardCardActionLabel,
  boardColumnForOrder,
  columnKeyForStatus,
  formatKdsKitchenTimer,
  formatKdsWaitLabel,
  getKdsTicketTitle,
  getOrderTypeTag,
  getOrderTypeTagClass,
  isDeliveryWaitingForAgent,
  kdsAgeingTicketClass,
  kdsRequiresPrepMinutes,
  kdsTicketMonitorBadge,
  orderShowsPendingAmendBadge,
  staffKdsBoardColumns,
  WAITING_FOR_DELIVERY_AGENT_LABEL,
  type KdsBoardCardAction,
  type StaffKdsBoardColumnKey,
} from "./staffKdsUtils";

type StaffKdsTicketRailBaseProps = {
  orders: KdsQueueOrder[];
  onSelectOrder: (order: KdsQueueOrder) => void;
};

type StaffKdsTicketRailInteractiveProps = StaffKdsTicketRailBaseProps & {
  readOnly?: false;
  busyOrderId: number | null;
  busyMenuItemId?: number | null;
  prepState: OrderAcceptPrepState;
  onSelectPrepPreset: (orderId: number, minutes: number) => void;
  onSelectPrepCustom: (orderId: number) => void;
  onPrepCustomChange: (orderId: number, value: string) => void;
  onAccept: (order: KdsQueueOrder) => void;
  onBump: (order: KdsQueueOrder) => void;
  onEightySix?: (menuItemId: number, menuItemName: string) => void;
};

type StaffKdsTicketRailReadOnlyProps = StaffKdsTicketRailBaseProps & {
  readOnly: true;
};

export type StaffKdsTicketRailProps =
  | StaffKdsTicketRailInteractiveProps
  | StaffKdsTicketRailReadOnlyProps;

function useLiveElapsedSeconds(order: KdsQueueOrder): number | null {
  const [elapsed, setElapsed] = useState<number | null>(order.elapsed_seconds ?? null);

  useEffect(() => {
    if (!order.accepted_at || order.elapsed_seconds == null) {
      setElapsed(null);
      return;
    }
    const acceptedMs = new Date(order.accepted_at).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - acceptedMs) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [order.accepted_at, order.elapsed_seconds, order.id]);

  return elapsed;
}

function ticketStatusLine(order: KdsQueueOrder, elapsed: number | null): string {
  const tier = order.ageing_tier ?? "new";
  const columnKey = columnKeyForStatus(order.status);

  if (order.status === "pending" || tier === "new" || elapsed == null) {
    return formatKdsWaitLabel(order.created_at);
  }
  if (columnKey === "ready") return "Ready";
  return formatKdsKitchenTimer(elapsed, order.prep_minutes);
}

function serviceTagLabel(order: KdsQueueOrder): string {
  return getOrderTypeTag(order).toUpperCase();
}

function minimalDishLine(item: KdsQueueOrder["items"][number]): string {
  const name = item.variant_name
    ? `${item.menu_item_name} · ${item.variant_name}`
    : item.menu_item_name;
  return `${item.quantity}× ${name}`;
}

function actionButtonClass(action: KdsBoardCardAction): string {
  if (action === "accept") return "bg-slate-900 hover:bg-slate-800 text-white";
  if (action === "start_prep") return "bg-sky-600 hover:bg-sky-700 text-white";
  if (action === "mark_ready") return "bg-orange-600 hover:bg-orange-700 text-white";
  if (action === "serve") return "bg-emerald-600 hover:bg-emerald-700 text-white";
  return "bg-slate-100 text-slate-600";
}

type KdsTicketCardProps = {
  order: KdsQueueOrder;
  boardColumn: StaffKdsBoardColumnKey;
  readOnly: boolean;
  interactive?: StaffKdsTicketRailInteractiveProps;
  onSelectOrder: (order: KdsQueueOrder) => void;
};

const KdsTicketCard = ({ order, boardColumn, readOnly, interactive, onSelectOrder }: KdsTicketCardProps) => {
  const elapsed = useLiveElapsedSeconds(order);
  const ageingTier = order.ageing_tier ?? "new";
  const typeClass = getOrderTypeTagClass(order);
  const monitorBadge = kdsTicketMonitorBadge(order);
  const isBusy = !readOnly && interactive?.busyOrderId === order.id;
  const prepMinutes = interactive ? resolveAcceptPrepMinutes(order.id, interactive.prepState) : null;
  const needsPrep = interactive && kdsRequiresPrepMinutes(order);
  const statusLine = ticketStatusLine(order, elapsed);
  const isReady = columnKeyForStatus(order.status) === "ready";
  const hasPendingAmendItems = orderShowsPendingAmendBadge(order);
  const columnMeta = staffKdsBoardColumns.find((c) => c.key === boardColumn)!;
  const cardAction = boardCardActionForOrder(order, boardColumn);
  const actionLabel = boardCardActionLabel(cardAction, order);

  const activeItems = order.items.filter((item) => item.item_status !== "cancelled");
  const visibleItems = activeItems.slice(0, 2);
  const hiddenCount = Math.max(0, activeItems.length - visibleItems.length);

  const handleAction = () => {
    if (!interactive || cardAction === "none") return;
    if (cardAction === "mark_ready") {
      interactive.onBump(order);
      return;
    }
    interactive.onAccept(order);
  };

  return (
    <article
      className={cn(
        "flex min-h-[132px] flex-col overflow-hidden rounded-xl border bg-white shadow-sm",
        "border-l-[4px]",
        columnMeta.cardAccent,
        kdsAgeingTicketClass(ageingTier),
      )}
    >
      <button
        type="button"
        className="shrink-0 px-2.5 py-1.5 text-left"
        onClick={() => onSelectOrder(order)}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            <p className="truncate text-[13px] font-bold text-slate-900">{getKdsTicketTitle(order)}</p>
            <Badge
              className={cn(
                "shrink-0 border px-1 py-0 text-[7px] font-bold leading-3 tracking-wide",
                typeClass,
              )}
            >
              {serviceTagLabel(order)}
            </Badge>
            {hasPendingAmendItems ? (
              <Badge className="shrink-0 border border-amber-300 bg-amber-50 px-1 py-0 text-[7px] font-bold text-amber-800 hover:bg-amber-50">
                +New
              </Badge>
            ) : null}
          </div>
          <span
            className={cn(
              "shrink-0 rounded px-1 py-0.5 text-[9px] font-bold tabular-nums",
              ageingTier === "critical" && "bg-red-100 text-red-700",
              ageingTier === "warning" && "bg-amber-100 text-amber-800",
              ageingTier === "on_track" && "bg-slate-100 text-slate-600",
              (order.status === "pending" || ageingTier === "new") && "bg-slate-100 text-slate-500",
              isReady && "bg-emerald-100 text-emerald-700",
            )}
          >
            {statusLine}
          </span>
        </div>
      </button>

      <div className="flex min-h-0 flex-1 flex-col justify-center border-y border-slate-100 px-2.5 py-1">
        {visibleItems.length === 0 ? (
          <p className="text-[11px] text-slate-400">No items</p>
        ) : (
          visibleItems.map((item) => (
            <p
              key={item.id}
              className="truncate text-[12px] font-semibold leading-tight text-slate-900"
              title={minimalDishLine(item)}
            >
              {minimalDishLine(item)}
            </p>
          ))
        )}
        {hiddenCount > 0 ? (
          <p className="text-[10px] font-medium text-slate-500">+{hiddenCount} more</p>
        ) : null}
      </div>

      <div className="shrink-0 px-2.5 py-1.5">
        {readOnly ? (
          <span
            className={cn(
              "block rounded-md px-2 py-1 text-center text-[10px] font-semibold",
              monitorBadge.className,
            )}
          >
            {monitorBadge.label}
          </span>
        ) : cardAction === "accept" && interactive ? (
          <div className="space-y-1">
            {needsPrep ? (
              <OrderAcceptPrepSelector
                orderId={order.id}
                state={interactive.prepState}
                compact
                onSelectPreset={interactive.onSelectPrepPreset}
                onSelectCustom={interactive.onSelectPrepCustom}
                onCustomChange={interactive.onPrepCustomChange}
              />
            ) : null}
            <Button
              size="sm"
              className={cn("h-7 w-full rounded-md text-[11px] font-bold", actionButtonClass(cardAction))}
              disabled={isBusy || (needsPrep && !prepMinutes)}
              onClick={handleAction}
            >
              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : actionLabel}
            </Button>
          </div>
        ) : cardAction !== "none" && interactive ? (
          <Button
            size="sm"
            className={cn("h-7 w-full rounded-md text-[11px] font-bold", actionButtonClass(cardAction))}
            disabled={isBusy}
            onClick={handleAction}
          >
            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : actionLabel}
          </Button>
        ) : (
          <p className="rounded-md bg-slate-50 py-1 text-center text-[10px] font-medium text-slate-500">
            {isDeliveryWaitingForAgent(order)
              ? WAITING_FOR_DELIVERY_AGENT_LABEL
              : "In progress"}
          </p>
        )}
      </div>
    </article>
  );
};

const StaffKdsTicketRail = (props: StaffKdsTicketRailProps) => {
  const { orders, onSelectOrder, readOnly = false } = props;

  const ordersByColumn = useMemo(() => {
    const grouped: Record<StaffKdsBoardColumnKey, KdsQueueOrder[]> = {
      waiting: [],
      cooking: [],
      ready: [],
      serve: [],
    };

    for (const order of orders) {
      const column = boardColumnForOrder(order.status);
      if (!column) continue;
      grouped[column].push(order);
    }

    const sortFn = (a: KdsQueueOrder, b: KdsQueueOrder) => {
      if (a.is_overdue && !b.is_overdue) return -1;
      if (!a.is_overdue && b.is_overdue) return 1;
      // Newest orders first
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    };

    for (const key of Object.keys(grouped) as StaffKdsBoardColumnKey[]) {
      grouped[key].sort(sortFn);
    }

    return grouped;
  }, [orders]);

  const totalOrders = orders.length;

  if (totalOrders === 0) {
    return (
      <div className="flex h-full min-h-[280px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/80">
        <div className="text-center">
          <Inbox className="mx-auto mb-2 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-600">No kitchen tickets</p>
          <p className="mt-0.5 text-xs text-slate-400">New orders will appear in the board columns.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-3 lg:grid-cols-4">
      {staffKdsBoardColumns.map((column) => {
        const columnOrders = ordersByColumn[column.key];

        return (
          <section
            key={column.key}
            className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <header className={cn("flex items-center justify-between gap-2 px-3 py-2.5", column.headerClass)}>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight tracking-tight">{column.title}</p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">{column.hint}</p>
              </div>
              <span
                className={cn(
                  "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums",
                  column.badgeClass,
                )}
              >
                {columnOrders.length}
              </span>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-slate-50/70 p-2">
              {columnOrders.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white py-8 text-slate-400">
                  <Inbox className="mb-1.5 h-4 w-4 opacity-50" />
                  <p className="text-[11px] font-medium">No tickets</p>
                </div>
              ) : (
                columnOrders.map((order) => (
                  <KdsTicketCard
                    key={order.id}
                    order={order}
                    boardColumn={column.key}
                    readOnly={readOnly}
                    interactive={readOnly ? undefined : props}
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

export default StaffKdsTicketRail;
