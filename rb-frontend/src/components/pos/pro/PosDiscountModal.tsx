import { useEffect, useMemo, useState } from 'react';
import { Loader2, Percent, Tag } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { PosBill } from '@/types/pos';

type DiscountType = 'percent' | 'flat';

type PosDiscountModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill: PosBill | null;
  autoLimitPercent: number;
  hasManagerPin: boolean;
  isSubmitting?: boolean;
  onSubmit: (payload: {
    type: DiscountType;
    value: number;
    reason: string;
    manager_pin?: string;
  }) => void;
};

const PosDiscountModal = ({
  open,
  onOpenChange,
  bill,
  autoLimitPercent,
  hasManagerPin,
  isSubmitting,
  onSubmit,
}: PosDiscountModalProps) => {
  const [type, setType] = useState<DiscountType>('percent');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [managerPin, setManagerPin] = useState('');

  useEffect(() => {
    if (!open) return;
    if (bill?.discount_type === 'percent' || bill?.discount_type === 'flat') {
      setType(bill.discount_type);
      setValue(String(bill.discount_value ?? ''));
      setReason(bill.discount_reason ?? '');
    } else {
      setType('percent');
      setValue('');
      setReason('');
    }
    setManagerPin('');
  }, [open, bill]);

  const subtotal = Number(bill?.subtotal ?? 0);
  const parsedValue = Number(value);
  const effectivePercent = useMemo(() => {
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) return 0;
    if (type === 'percent') return parsedValue;
    if (subtotal <= 0) return 100;
    return (parsedValue / subtotal) * 100;
  }, [parsedValue, subtotal, type]);

  const pinRequired = effectivePercent >= autoLimitPercent && parsedValue > 0;

  const handleSubmit = () => {
    onSubmit({
      type,
      value: parsedValue,
      reason: reason.trim(),
      ...(pinRequired ? { manager_pin: managerPin } : {}),
    });
  };

  const handleRemove = () => {
    onSubmit({ type: 'flat', value: 0, reason: 'Discount removed' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Apply discount</DialogTitle>
          <DialogDescription>
            Discount is applied after tax on the bill total. Each save replaces the previous discount.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            {(['percent', 'flat'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setType(option)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold',
                  type === option
                    ? 'border-[#FF5722] bg-orange-50 text-[#FF5722]'
                    : 'border-slate-200 text-slate-600',
                )}
              >
                {option === 'percent' ? <Percent className="h-3.5 w-3.5" /> : <Tag className="h-3.5 w-3.5" />}
                {option === 'percent' ? 'Percent' : 'Flat ₹'}
              </button>
            ))}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              {type === 'percent' ? 'Discount percent' : 'Discount amount (₹)'}
            </label>
            <input
              type="number"
              min={0}
              step={type === 'percent' ? '0.01' : '1'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
              placeholder={type === 'percent' ? 'e.g. 10' : 'e.g. 100'}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Reason</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={255}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
              placeholder="Required for audit"
            />
          </div>

          {pinRequired ? (
            <div>
              <label className="text-xs font-semibold text-slate-700">Manager PIN</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-amber-200 bg-amber-50 px-3 text-sm tracking-widest"
                placeholder={hasManagerPin ? 'Enter branch manager PIN' : 'PIN not configured'}
              />
              <p className="mt-1 text-[11px] text-amber-800">
                Discounts at or above {autoLimitPercent}% of subtotal require manager approval.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {Number(bill?.discount_amount ?? 0) > 0 ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleRemove}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Remove discount
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={isSubmitting || !reason.trim() || !Number.isFinite(parsedValue)}
            onClick={handleSubmit}
            className={cn(
              'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-60',
              posPrimaryBtn,
            )}
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Apply discount
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PosDiscountModal;
