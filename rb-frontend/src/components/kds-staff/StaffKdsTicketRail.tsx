import { useEffect, useState } from "react";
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
  columnKeyForStatus,
  formatKdsElapsed,
  formatKdsTicketItem,
  formatKdsWaitLabel,
  getKdsTicketTitle,
  getOrderTypeTagClass,
  kdsAgeingTicketClass,
  kdsCanBump,
  kdsRequiresPrepMinutes,
  kdsTicketMonitorBadge,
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
  const time = formatKdsElapsed(elapsed);
  return order.prep_minutes ? `${time} / ${order.prep_minutes}m` : time;
}

type KdsTicketCardProps = {
  order: KdsQueueOrder;
  readOnly: boolean;
  interactive?: StaffKdsTicketRailInteractiveProps;
  onSelectOrder: (order: KdsQueueOrder) => void;
};

const KdsTicketCard = ({ order, readOnly, interactive, onSelectOrder }: KdsTicketCardProps) => {
  const elapsed = useLiveElapsedSeconds(order);
  const ageingTier = order.ageing_tier ?? "new";
  const typeClass = getOrderTypeTagClass(order);
  const monitorBadge = kdsTicketMonitorBadge(order);
  const isBusy = !readOnly && interactive?.busyOrderId === order.id;
  const isPending = order.status === "pending";
  const canBump = !readOnly && interactive && kdsCanBump(order);
  const prepMinutes = interactive ? resolveAcceptPrepMinutes(order.id, interactive.prepState) : null;
  const needsPrep = interactive && kdsRequiresPrepMinutes(order);
  const statusLine = ticketStatusLine(order, elapsed);
  const isReady = columnKeyForStatus(order.status) === "ready";

  return (
    <article
      className={cn(
        "w-[200px] shrink-0 self-start rounded-lg border-2 bg-white shadow-sm",
        kdsAgeingTicketClass(ageingTier),
      )}
    >
      <button
        type="button"
        className="w-full border-b border-slate-100 px-2.5 py-2 text-left"
        onClick={() => onSelectOrder(order)}
      >
        <div className="flex items-start justify-between gap-1">
          <p className="truncate text-sm font-bold text-slate-900">{getKdsTicketTitle(order)}</p>
          <span
            className={cn(
              "shrink-0 text-[10px] font-semibold tabular-nums",
              ageingTier === "critical" && "text-red-600",
              ageingTier === "warning" && "text-amber-600",
              ageingTier === "on_track" && "text-slate-600",
              (order.status === "pending" || ageingTier === "new") && "text-slate-500",
              isReady && "text-green-600",
            )}
          >
            {statusLine}
          </span>
        </div>
        <Badge className={cn("mt-1 border px-1 py-0 text-[8px] font-semibold", typeClass)}>
          {order.service_type.replace("_", "-")}
        </Badge>
      </button>

      <ul className="space-y-1 border-b border-slate-100 px-2.5 py-1.5">
        {order.items.map((item) => {
          const menuItemId = item.menu_item;
          const isEightySixBusy =
            !readOnly && menuItemId != null && interactive?.busyMenuItemId === menuItemId;

          return (
            <li key={item.id} className="flex items-center justify-between gap-1 text-xs text-slate-800">
              <span className="min-w-0 truncate font-medium">{formatKdsTicketItem(item)}</span>
              {!readOnly && menuItemId != null && interactive?.onEightySix ? (
                <button
                  type="button"
                  className="shrink-0 text-[9px] font-bold text-red-600 hover:underline disabled:opacity-50"
                  disabled={isEightySixBusy}
                  onClick={() => interactive.onEightySix!(menuItemId, item.menu_item_name)}
                  title="Out of stock"
                >
                  {isEightySixBusy ? "…" : "Out"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="px-2 py-1.5">
        {readOnly ? (
          <span
            className={cn(
              "block rounded px-1.5 py-0.5 text-center text-[10px] font-semibold",
              monitorBadge.className,
            )}
          >
            {monitorBadge.label}
          </span>
        ) : isPending && interactive ? (
          <div className="space-y-1.5">
            <OrderAcceptPrepSelector
              orderId={order.id}
              state={interactive.prepState}
              compact
              onSelectPreset={interactive.onSelectPrepPreset}
              onSelectCustom={interactive.onSelectPrepCustom}
              onCustomChange={interactive.onPrepCustomChange}
            />
            <Button
              size="sm"
              className="h-7 w-full rounded-md bg-[#f05a28] text-[11px] font-semibold text-white hover:bg-[#d94f21]"
              disabled={isBusy || (needsPrep && !prepMinutes)}
              onClick={() => interactive.onAccept(order)}
            >
              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Accept"}
            </Button>
          </div>
        ) : canBump && interactive ? (
          <Button
            size="sm"
            className="h-7 w-full rounded-md bg-green-600 text-[11px] font-bold text-white hover:bg-green-700"
            disabled={isBusy}
            onClick={() => interactive.onBump(order)}
          >
            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Mark ready"}
          </Button>
        ) : (
          <p className="text-center text-[10px] font-medium text-green-700">Ready — awaiting pickup</p>
        )}
      </div>
    </article>
  );
};

const StaffKdsTicketRail = (props: StaffKdsTicketRailProps) => {
  const { orders, onSelectOrder, readOnly = false } = props;
  const sortedOrders = [...orders].sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    if (a.is_overdue && !b.is_overdue) return -1;
    if (!a.is_overdue && b.is_overdue) return 1;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  if (sortedOrders.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white/60 px-6 py-10 text-center">
        <Inbox className="mx-auto mb-2 h-8 w-8 text-slate-300" />
        <p className="text-sm font-medium text-slate-500">No kitchen tickets</p>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 overflow-x-auto pb-2">
      {sortedOrders.map((order) => (
        <KdsTicketCard
          key={order.id}
          order={order}
          readOnly={readOnly}
          interactive={readOnly ? undefined : props}
          onSelectOrder={onSelectOrder}
        />
      ))}
    </div>
  );
};

export default StaffKdsTicketRail;
