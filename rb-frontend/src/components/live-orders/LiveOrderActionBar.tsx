import { Loader2 } from "lucide-react";

import PrepTimeInput from "@/components/orders/PrepTimeInput";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TakeawayOrder, TakeawayOrderStatus } from "@/types/order";

import { getOrderAction } from "./liveOrderKdsUtils";

type LiveOrderActionBarProps = {
  order: TakeawayOrder;
  updatingId: number | null;
  defaultPrepMinutes: number;
  prepByOrder: Record<number, number>;
  onPrepChange: (orderId: number, minutes: number) => void;
  onStatus: (order: TakeawayOrder, status: TakeawayOrderStatus, rejectionReason?: string) => void;
  compact?: boolean;
  onClick?: (e: React.MouseEvent) => void;
};

const LiveOrderActionBar = ({
  order,
  updatingId,
  defaultPrepMinutes,
  prepByOrder,
  onPrepChange,
  onStatus,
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
    const acceptStatus: TakeawayOrderStatus =
      order.service_type === "dine_in" ? "accepted" : "confirmed";

    return (
      <div className={cn("space-y-2", compact && "space-y-1.5")} onClick={stop}>
        {!compact ? (
          <PrepTimeInput
            minutes={prepByOrder[order.id] ?? defaultPrepMinutes}
            onChange={(mins) => onPrepChange(order.id, mins)}
          />
        ) : null}
        <div className="flex gap-1.5">
          <Button
            size="sm"
            className={cn(
              "flex-1 bg-[#f05a28] text-white hover:bg-[#d94f21]",
              compact && "h-7 text-xs",
            )}
            disabled={isUpdating}
            onClick={() => void onStatus(order, acceptStatus)}
          >
            {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Accept"}
          </Button>
          {!compact ? (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 border-red-200 text-red-600 hover:bg-red-50"
              disabled={isUpdating}
              onClick={() => void onStatus(order, "rejected", "Rejected by restaurant")}
            >
              Reject
            </Button>
          ) : null}
        </div>
      </div>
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
          void onStatus(order, action.status);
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
