import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { PosOrderType } from '@/types/pos';

type PosCancelOrderDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderType: PosOrderType;
  onConfirm: (reason: string) => void;
  isSubmitting?: boolean;
};

const PosCancelOrderDialog = ({
  open,
  onOpenChange,
  orderType,
  onConfirm,
  isSubmitting,
}: PosCancelOrderDialogProps) => {
  const [reason, setReason] = useState('');

  const handleOpenChange = (next: boolean) => {
    if (!next) setReason('');
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
          <AlertDialogDescription>
            This cannot be undone.
            {orderType === 'dine_in' ? ' The table will be released.' : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <label htmlFor="cancel-reason" className="text-xs font-medium text-slate-600">
            Reason (optional)
          </label>
          <input
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Wrong table, customer left…"
            className="h-9 w-full rounded-lg border border-orange-100 px-3 text-sm outline-none focus:border-[#FF5722] focus:ring-2 focus:ring-[#FF5722]/15"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Go back</AlertDialogCancel>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onConfirm(reason.trim())}
            className="inline-flex h-10 items-center justify-center rounded-md bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {isSubmitting ? 'Cancelling…' : 'Yes, cancel order'}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default PosCancelOrderDialog;
