import { useEffect, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export const CUSTOMER_CANCEL_REASONS = [
  'Changed my mind',
  'Ordered by mistake',
  'Taking too long',
  'Need to change address or items',
  'Other',
] as const;

type CustomerCancelOrderDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void | Promise<void>;
  isSubmitting?: boolean;
};

const CustomerCancelOrderDialog = ({
  open,
  onOpenChange,
  onConfirm,
  isSubmitting = false,
}: CustomerCancelOrderDialogProps) => {
  const [selectedReason, setSelectedReason] = useState('');
  const [customReason, setCustomReason] = useState('');

  const reset = () => {
    setSelectedReason('');
    setCustomReason('');
  };

  useEffect(() => {
    if (!open) reset();
  }, [open]);

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const resolvedReason = (() => {
    if (!selectedReason) return '';
    if (selectedReason === 'Other') return customReason.trim();
    if (customReason.trim()) return `${selectedReason} — ${customReason.trim()}`;
    return selectedReason;
  })();

  const canSubmit = Boolean(resolvedReason);

  const handleConfirm = () => {
    if (!canSubmit || isSubmitting) return;
    void onConfirm(resolvedReason);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="rounded-2xl sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
          <AlertDialogDescription>
            Cancellation may not be possible once the restaurant starts preparing your order.
            If you continue, we&apos;ll send your request to the restaurant right away.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="cancel-reason-select" className="text-xs font-medium text-gray-600">
              Reason for cancellation
            </label>
            <Select value={selectedReason} onValueChange={setSelectedReason}>
              <SelectTrigger id="cancel-reason-select" className="h-10 rounded-xl">
                <SelectValue placeholder="Select a reason" />
              </SelectTrigger>
              <SelectContent>
                {CUSTOMER_CANCEL_REASONS.map((reason) => (
                  <SelectItem key={reason} value={reason}>
                    {reason}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cancel-reason-details" className="text-xs font-medium text-gray-600">
              {selectedReason === 'Other' ? 'Tell us more' : 'Additional details (optional)'}
            </label>
            <Textarea
              id="cancel-reason-details"
              value={customReason}
              onChange={(event) => setCustomReason(event.target.value)}
              placeholder={
                selectedReason === 'Other'
                  ? 'Please share why you want to cancel'
                  : 'Add any extra details for the restaurant'
              }
              className="min-h-[88px] resize-none rounded-xl"
            />
          </div>
        </div>

        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel disabled={isSubmitting} className="rounded-xl">
            Keep order
          </AlertDialogCancel>
          <Button
            type="button"
            disabled={!canSubmit || isSubmitting}
            onClick={handleConfirm}
            className="rounded-xl bg-red-600 text-white hover:bg-red-700"
          >
            {isSubmitting ? 'Cancelling…' : 'Yes, cancel order'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default CustomerCancelOrderDialog;
