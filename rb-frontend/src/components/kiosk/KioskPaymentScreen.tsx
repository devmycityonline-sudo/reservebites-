import { ArrowRight, Coins, CreditCard, Loader2, QrCode } from 'lucide-react';

import { KioskPageHeader } from '@/components/kiosk/KioskPageHeader';
import { kioskPageBg } from '@/lib/kioskTheme';
import { cn } from '@/lib/utils';
import type { KioskPaymentSession } from '@/services/kioskApi';

type PaymentMethod = 'card' | 'qr' | 'cash';

type KioskPaymentScreenProps = {
  grandTotal: number;
  formatCurrency: (val: number) => string;
  orderError: string | null;
  isProcessingPayment: boolean;
  paymentSession: KioskPaymentSession | null;
  onBack: () => void;
  onSelectPayment: (method: PaymentMethod) => void;
  onCancelPayment: () => void;
};

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  title: string;
  subtitle: string;
  icon: typeof CreditCard;
  accent: string;
}> = [
  {
    id: 'card',
    title: 'Card / Tap to Pay',
    subtitle: 'Debit, credit, or contactless terminal',
    icon: CreditCard,
    accent: 'from-blue-50 to-indigo-50',
  },
  {
    id: 'qr',
    title: 'UPI QR Code',
    subtitle: 'Scan with PhonePe, GPay, Paytm & more',
    icon: QrCode,
    accent: 'from-violet-50 to-purple-50',
  },
  {
    id: 'cash',
    title: 'Cash at Counter',
    subtitle: 'Pay the cashier when you collect your order',
    icon: Coins,
    accent: 'from-amber-50 to-orange-50',
  },
];

export function KioskPaymentScreen({
  grandTotal,
  formatCurrency,
  orderError,
  isProcessingPayment,
  paymentSession,
  onBack,
  onSelectPayment,
  onCancelPayment,
}: KioskPaymentScreenProps) {
  return (
    <div className={cn('relative flex h-full min-h-0 flex-col', kioskPageBg)}>
      {isProcessingPayment && !paymentSession ? (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-white/95 backdrop-blur-sm p-8">
          <Loader2 className="mb-6 h-16 w-16 animate-spin text-[#E8612C]" />
          <h3 className="text-2xl sm:text-3xl font-black text-[#1A1A1A]">Processing payment</h3>
          <p className="mt-2 text-center text-gray-500 max-w-sm">Please wait a moment…</p>
        </div>
      ) : null}

      {paymentSession ? (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-white/98 backdrop-blur-sm p-6 sm:p-10">
          <div className="w-full max-w-md rounded-3xl border-2 border-orange-100 bg-gradient-to-br from-orange-50 to-white p-8 text-center shadow-xl">
            <p className="text-xs font-black uppercase tracking-widest text-gray-400">Complete payment</p>
            <p className="mt-3 text-4xl font-black text-[#E8612C]">{formatCurrency(Number(paymentSession.amount))}</p>
            <p className="mt-2 text-sm font-bold text-gray-500">Ref: {paymentSession.reference}</p>
            <p className="mt-6 text-sm text-gray-600 leading-relaxed">
              Complete payment in the Razorpay window. We&apos;ll confirm automatically.
            </p>
            {isProcessingPayment ? (
              <Loader2 className="mx-auto mt-6 h-8 w-8 animate-spin text-[#E8612C]" />
            ) : null}
          </div>
          <button
            type="button"
            onClick={onCancelPayment}
            className="mt-6 text-sm font-bold text-gray-500 hover:text-gray-700"
          >
            Choose a different method
          </button>
        </div>
      ) : null}

      <KioskPageHeader
        title="Payment"
        backLabel="Cart"
        onBack={onBack}
        currentScreen={5}
        showSteps
        rightSlot={
          <span className="rounded-full bg-[#E8612C] px-3 py-1.5 text-xs font-black text-white">
            {formatCurrency(grandTotal)}
          </span>
        }
      />

      <div className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-8">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-8 text-center">
            <h2 className="text-2xl sm:text-4xl font-black text-[#1A1A1A]">How would you like to pay?</h2>
            <p className="mt-2 text-gray-500">Choose a secure payment option below</p>
          </div>

          {orderError ? (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-600">
              {orderError}
            </div>
          ) : null}

          <div className="space-y-4">
            {PAYMENT_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSelectPayment(option.id)}
                  className="group flex w-full items-center justify-between gap-4 rounded-3xl border-2 border-gray-100 bg-white p-5 sm:p-6 text-left shadow-sm transition hover:border-[#E8612C] hover:shadow-lg active:scale-[0.99]"
                >
                  <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                    <div
                      className={cn(
                        'flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-[#E8612C]',
                        option.accent,
                      )}
                    >
                      <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-black text-[#1A1A1A] group-hover:text-[#E8612C] transition-colors">
                        {option.title}
                      </h3>
                      <p className="text-sm text-gray-400 mt-0.5">{option.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-6 w-6 shrink-0 text-gray-300 group-hover:text-[#E8612C] transition-colors" />
                </button>
              );
            })}
          </div>

          <p className="mt-10 text-center text-xs font-bold uppercase tracking-widest text-gray-400">
            Safe & encrypted checkout
          </p>
        </div>
      </div>
    </div>
  );
}
