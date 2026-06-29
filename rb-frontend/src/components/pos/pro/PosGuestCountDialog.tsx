import { useEffect, useState } from 'react';
import { Minus, Plus, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { POS_ORANGE, posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';

type PosGuestCountDialogProps = {
  open: boolean;
  tableNumber: string;
  capacity: number;
  initialCount: number;
  title?: string;
  description?: string;
  confirmLabel?: string;
  isSubmitting?: boolean;
  onConfirm: (count: number) => void;
  onOpenChange: (open: boolean) => void;
};

const PosGuestCountDialog = ({
  open,
  tableNumber,
  capacity,
  initialCount,
  title,
  description,
  confirmLabel = 'Confirm',
  isSubmitting,
  onConfirm,
  onOpenChange,
}: PosGuestCountDialogProps) => {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    if (open) setCount(Math.min(Math.max(initialCount, 1), capacity));
  }, [open, initialCount, capacity]);

  const decrement = () => setCount((value) => Math.max(1, value - 1));
  const increment = () => setCount((value) => Math.min(capacity, value + 1));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title ?? `Open Table ${tableNumber}`}</DialogTitle>
          <DialogDescription>
            {description ?? 'Set the number of guests before starting the order.'}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Users className="h-4 w-4" style={{ color: POS_ORANGE }} />
              Guests
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={decrement}
                disabled={count <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center text-lg font-bold text-slate-900">{count}</span>
              <button
                type="button"
                onClick={increment}
                disabled={count >= capacity}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Max capacity: {capacity}</p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            className={cn('w-full text-white', posPrimaryBtn)}
            disabled={isSubmitting}
            onClick={() => onConfirm(count)}
          >
            {isSubmitting ? 'Saving…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PosGuestCountDialog;
