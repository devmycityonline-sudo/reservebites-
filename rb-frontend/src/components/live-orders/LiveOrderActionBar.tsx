import { Loader2 } from "lucide-react";

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from "@/components/orders/OrderAcceptPrepSelector";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

import { getOrderAction, WAITING_FOR_DELIVERY_AGENT_LABEL } from "./liveOrderKdsUtils";

type LiveOrderActionBarProps = {
  order: TakeawayOrder;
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
  /** When set, non-pending drive-through actions use this instead of onStatus. */
  onAdvanceOrder?: (order: TakeawayOrder) => void | Promise<void>;
  onDriveThroughAction?: (
    order: TakeawayOrder,
    action: string,
    prepMinutes?: number,
  ) => void | Promise<void>;
  compact?: boolean;
  onClick?: (e: React.MouseEvent) => void;
};

const LiveOrderActionBar = ({
  order,
  updatingId,
  prepState,
  onSelectPrepPreset,
  onSelectPrepCustom,
  onPrepCustomChange,
  onStatus,
  onAdvanceOrder,
  onDriveThroughAction,
  compact = false,
  onClick,
}: LiveOrderActionBarProps) => {
  const action = getOrderAction(order);
  const isUpdating = updatingId === order.id;

  const stop = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClick?.(e);
  };

  if (action === "pending") {
    const isDriveThrough = order.service_type === "drive_through";
    const acceptStatus: TakeawayOrderStatus =
      order.service_type === "dine_in" || order.service_type === "takeaway"
        ? "accepted"
        : "confirmed";
    const prepMinutes = resolveAcceptPrepMinutes(order.id, prepState);

    return (
      <div className={cn("min-w-0 space-y-2", compact && "space-y-1.5")} onClick={stop}>
        {!compact ? (
          <OrderAcceptPrepSelector
            orderId={order.id}
            state={prepState}
            onSelectPreset={onSelectPrepPreset}
            onSelectCustom={onSelectPrepCustom}
            onCustomChange={onPrepCustomChange}
          />
        ) : null}
        <div className="flex min-w-0 gap-1.5">
          <Button
            size="sm"
            className={cn(
              "min-w-0 flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]",
              compact && "h-7 text-xs",
            )}
            disabled={isUpdating || !prepMinutes}
            onClick={() => {
              if (!prepMinutes) return;
              if (isDriveThrough && onDriveThroughAction) {
                void onDriveThroughAction(order, "accept", prepMinutes);
              } else {
                void onStatus(order, acceptStatus, { prepMinutes });
              }
            }}
          >
            {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Accept"}
          </Button>
          {!compact ? (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
              disabled={isUpdating}
              onClick={() => {
                if (isDriveThrough && onDriveThroughAction) {
                  void onDriveThroughAction(order, "reject");
                } else {
                  void onStatus(order, "rejected", { rejectionReason: "Rejected by restaurant" });
                }
              }}
            >
              Reject
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (action === "waiting_agent") {
    return (
      <p className={cn("text-center text-xs text-slate-500", compact && "py-0.5")} onClick={stop}>
        {WAITING_FOR_DELIVERY_AGENT_LABEL}
      </p>
    );
  }

  if (action) {
    return (
      <Button
        size="sm"
        className={cn(
          "w-full bg-[#f05a28] text-white hover:bg-[#d94f21]",
          compact && "h-7 text-xs",
        )}
        disabled={isUpdating}
        onClick={(e) => {
          stop(e);
          if (onAdvanceOrder) {
            void onAdvanceOrder(order);
          } else {
            void onStatus(order, action.status);
          }
        }}
      >
        {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : action.label}
      </Button>
    );
  }

  return (
    <p className={cn("text-center text-xs text-slate-400", compact && "py-0.5")}>
      No action needed
    </p>
  );
};

export default LiveOrderActionBar;
