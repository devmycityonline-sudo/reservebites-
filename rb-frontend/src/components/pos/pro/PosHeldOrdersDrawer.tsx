import { formatDistanceToNow } from 'date-fns';
import { Loader2, PauseCircle } from 'lucide-react';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { POS_ORDER_TYPE_META } from '@/types/pos';
import type { PosHeldOrder } from '@/types/pos';
import { cn } from '@/lib/utils';
import { posPrimaryBtn } from '@/lib/posTheme';

type PosHeldOrdersDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orders: PosHeldOrder[];
  isLoading?: boolean;
  isRecallingId?: number | null;
  onRecall: (orderId: number) => void;
};

const PosHeldOrdersDrawer = ({
  open,
  onOpenChange,
  orders,
  isLoading,
  isRecallingId,
  onRecall,
}: PosHeldOrdersDrawerProps) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <PauseCircle className="h-5 w-5 text-amber-600" />
          Held Orders
        </SheetTitle>
      </SheetHeader>

      <div className="mt-4 flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading held orders…
          </div>
        ) : orders.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No held orders right now.</p>
        ) : (
          <ul className="space-y-2">
            {orders.map((order) => {
              const typeLabel = POS_ORDER_TYPE_META[order.service_type]?.label ?? order.service_type;
              const heldLabel = order.held_at
                ? formatDistanceToNow(new Date(order.held_at), { addSuffix: true })
                : 'Recently';
              return (
                <li
                  key={order.id}
                  className="rounded-xl border border-amber-100 bg-amber-50/60 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {order.order_number}
                      </p>
                      <p className="text-xs text-slate-600">
                        {typeLabel} · {order.customer_ref}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {order.item_count} item{order.item_count === 1 ? '' : 's'} · ₹
                        {Number(order.total_amount).toFixed(2)} · held {heldLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isRecallingId === order.id}
                      onClick={() => onRecall(order.id)}
                      className={cn(
                        'shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60',
                        posPrimaryBtn,
                      )}
                    >
                      {isRecallingId === order.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        'Recall'
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SheetContent>
  </Sheet>
);

export default PosHeldOrdersDrawer;
