import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, QrCode, X } from 'lucide-react';
import { toast } from 'sonner';

import { PosRazorpayModal } from '@/components/pos/pro/PosRazorpayModal';
import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import { checkoutPaymentApi } from '@/services/checkoutPaymentApi';
import { posApi } from '@/services/posApi';
import type { PosBill, PosBillPaymentMethod } from '@/types/pos';

type PosPaymentSectionProps = {
  bill: PosBill;
  onFullyPaid: (bill: PosBill) => void;
  onPrintReceipt?: () => void;
  onRazorpayOpenChange?: (open: boolean) => void;
};

const METHODS: { id: PosBillPaymentMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'upi', label: 'UPI' },
  { id: 'wallet', label: 'Wallet' },
];

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PosPaymentSection = ({ bill, onFullyPaid, onPrintReceipt, onRazorpayOpenChange }: PosPaymentSectionProps) => {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PosBillPaymentMethod>('cash');
  const [amount, setAmount] = useState('');
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);

  const setRazorpayOpenState = (open: boolean) => {
    setRazorpayOpen(open);
    onRazorpayOpenChange?.(open);
  };

  useEffect(() => {
    checkoutPaymentApi
      .config()
      .then((res) => setRazorpayEnabled(Boolean(res.data.razorpay_enabled)))
      .catch(() => setRazorpayEnabled(false));
  }, []);

  const paymentsQuery = useQuery({
    queryKey: ['pos-bill-payments', bill.id],
    queryFn: () => posApi.getBillPayments(bill.id),
  });

  const summary = paymentsQuery.data?.summary;
  const payments = paymentsQuery.data?.payments ?? [];
  const balanceDue = Number(summary?.balance_due ?? bill.balance_due ?? bill.total);
  const amountPaid = Number(summary?.total_paid ?? bill.amount_paid ?? 0);
  const isFullyPaid = summary?.is_fully_paid ?? bill.status === 'paid';
  const changeDue = Number(summary?.change_due ?? 0);

  useEffect(() => {
    if (!isFullyPaid && balanceDue > 0) {
      setAmount(balanceDue.toFixed(2));
    }
  }, [balanceDue, isFullyPaid]);

  const addMutation = useMutation({
    mutationFn: (payload: { amount: number; method: PosBillPaymentMethod }) =>
      posApi.addBillPayment(bill.id, payload),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['pos-bill-payments', bill.id] });
      if (data.bill.status === 'paid') {
        onFullyPaid(data.bill);
      }
      if (Number(data.change_due) > 0) {
        toast.message(`Change due: ${formatRupee(Number(data.change_due))}`);
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (paymentId: number) => posApi.removeBillPayment(bill.id, paymentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pos-bill-payments', bill.id] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to remove payment');
    },
  });

  const submitPayment = (payAmount: number, payMethod: PosBillPaymentMethod) => {
    if (payAmount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    addMutation.mutate({ amount: payAmount, method: payMethod });
  };

  const quickPay = (payMethod: PosBillPaymentMethod) => {
    submitPayment(balanceDue, payMethod);
  };

  const busy = addMutation.isPending || removeMutation.isPending;

  return (
    <div className="space-y-3 border-t border-orange-100 pt-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF5722]">Payment</p>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-orange-50/60 p-2">
          <p className="text-slate-500">Balance Due</p>
          <p className="text-base font-bold text-slate-900">{formatRupee(balanceDue)}</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-2">
          <p className="text-slate-500">Amount Paid</p>
          <p className="text-base font-bold text-slate-900">{formatRupee(amountPaid)}</p>
        </div>
      </div>

      {isFullyPaid ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-emerald-800">
          <CheckCircle2 className="mr-1 inline h-4 w-4" />
          PAID ✓
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {(['cash', 'card', 'upi'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={busy}
                onClick={() => quickPay(m)}
                className="rounded-lg border border-orange-100 py-2 text-[11px] font-semibold text-slate-700 hover:border-[#FF5722]/40 disabled:opacity-60"
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>

          {razorpayEnabled ? (
            <button
              type="button"
              disabled={busy || balanceDue <= 0}
              onClick={() => setRazorpayOpenState(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#FF5722]/30 bg-orange-50 py-2.5 text-[11px] font-bold text-[#FF5722] hover:bg-orange-100 disabled:opacity-60"
            >
              <QrCode className="h-4 w-4" />
              Razorpay QR · {formatRupee(balanceDue)}
            </button>
          ) : null}

          <div className="flex flex-wrap gap-1">
            {METHODS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className={cn(
                  'rounded-lg border px-2 py-1 text-[10px] font-semibold',
                  method === id
                    ? 'border-[#FF5722] bg-orange-50 text-[#FF5722]'
                    : 'border-orange-100 text-slate-600',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-orange-100 px-2 text-sm outline-none focus:border-[#FF5722]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => submitPayment(Number(amount), method)}
              className={cn('rounded-lg px-3 py-2 text-xs font-bold text-white disabled:opacity-60', posPrimaryBtn)}
            >
              {addMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
            </button>
          </div>
        </>
      )}

      {payments.length > 0 ? (
        <ul className="space-y-1">
          {payments.map((payment) => (
            <li
              key={payment.id}
              className="flex items-center justify-between rounded-lg border border-orange-50 bg-orange-50/30 px-2 py-1.5 text-xs"
            >
              <span className="font-semibold capitalize text-slate-800">
                {payment.method} — {formatRupee(Number(payment.amount))}
              </span>
              {!isFullyPaid ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeMutation.mutate(payment.id)}
                  className="rounded p-0.5 text-slate-400 hover:text-red-600 disabled:opacity-60"
                  aria-label="Remove payment"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {changeDue > 0 && isFullyPaid ? (
        <p className="text-xs font-semibold text-amber-700">Change due: {formatRupee(changeDue)}</p>
      ) : null}

      {isFullyPaid && onPrintReceipt ? (
        <button
          type="button"
          onClick={onPrintReceipt}
          className="flex w-full items-center justify-center rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700"
        >
          Print Receipt
        </button>
      ) : null}

      <PosRazorpayModal
        open={razorpayOpen}
        onOpenChange={setRazorpayOpenState}
        bill={bill}
        amount={balanceDue}
        onPaid={() => {
          void queryClient.invalidateQueries({ queryKey: ['pos-bill-payments', bill.id] });
          void posApi.getBillPayments(bill.id).then((data) => {
            if (data.summary.is_fully_paid) {
              onFullyPaid(data.bill);
            }
          });
        }}
      />
    </div>
  );
};

export default PosPaymentSection;
