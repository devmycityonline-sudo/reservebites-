import { ArrowRight, Minus, Plus, ShoppingBag, Sparkles, Tag, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { KioskImage } from '@/components/kiosk/KioskImage';
import { KioskPageHeader } from '@/components/kiosk/KioskPageHeader';
import { formatKioskLineSummary } from '@/lib/kioskCart';
import { kioskBtnPrimary, kioskPageBg } from '@/lib/kioskTheme';
import { cn } from '@/lib/utils';
import type { KioskCartLine } from '@/utils/kioskMenuMapper';

type OrderType = 'dine-in' | 'takeaway';

type KioskCartScreenProps = {
  cartItems: KioskCartLine[];
  orderType: OrderType | null;
  subtotal: number;
  discount: number;
  gst: number;
  grandTotal: number;
  taxPending?: boolean;
  taxUnavailable?: boolean;
  taxError?: string | null;
  promoCode: string;
  isPromoApplied: boolean;
  customerPhone?: string;
  onCustomerPhoneChange?: (phone: string) => void;
  promoValidating?: boolean;
  formatCurrency: (val: number) => string;
  onBack: () => void;
  onProceed: () => void;
  onPromoCodeChange: (code: string) => void;
  onApplyPromo: () => void;
  onRemovePromo: () => void;
  onRemoveItem: (cartKey: string) => void;
  onDeleteItem: (cartKey: string) => void;
  onAddLine: (line: KioskCartLine) => void;
  orderTypeBadge: ReactNode;
};

export function KioskCartScreen({
  cartItems,
  orderType,
  subtotal,
  discount,
  gst,
  grandTotal,
  taxPending = false,
  taxUnavailable = false,
  taxError = null,
  promoCode,
  isPromoApplied,
  customerPhone = '',
  onCustomerPhoneChange,
  promoValidating = false,
  formatCurrency,
  onBack,
  onProceed,
  onPromoCodeChange,
  onApplyPromo,
  onRemovePromo,
  onRemoveItem,
  onDeleteItem,
  onAddLine,
  orderTypeBadge,
}: KioskCartScreenProps) {
  const totalItems = cartItems.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className={cn('flex h-full min-h-0 flex-col', kioskPageBg)}>
      <KioskPageHeader
        title="Your Order"
        backLabel="Menu"
        onBack={onBack}
        currentScreen={4}
        showSteps
        rightSlot={orderTypeBadge}
      />

      {cartItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 scale-150 rounded-full bg-orange-200/40 blur-2xl" />
            <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-white shadow-inner">
              <ShoppingBag className="h-14 w-14 text-[#E8612C]/60" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-black text-gray-800">Your cart is empty</h3>
          <p className="mt-2 max-w-sm text-gray-500">
            Browse our menu and add something delicious to get started!
          </p>
          <button
            type="button"
            onClick={onBack}
            className={cn('mt-8 rounded-2xl px-10 py-4 text-base font-black', kioskBtnPrimary)}
          >
            Browse Menu
          </button>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row gap-0 lg:gap-0 overflow-hidden">
          {/* Items column */}
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            <div className="mx-auto w-full max-w-3xl space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-gray-500">
                  {totalItems} item{totalItems !== 1 ? 's' : ''} · {orderType === 'dine-in' ? 'Dine in' : 'Takeaway'}
                </p>
                <span className="flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#E8612C]">
                  <Sparkles className="h-3 w-3" /> Freshly prepared
                </span>
              </div>

              {cartItems.map((item) => {
                const lineSummary = formatKioskLineSummary(item);
                return (
                  <article
                    key={item.cartKey}
                    className="group flex gap-4 rounded-3xl border border-orange-100/70 bg-white p-4 shadow-sm transition hover:border-orange-200 hover:shadow-md sm:p-5"
                  >
                    <div className="relative shrink-0">
                      <KioskImage
                        src={item.image}
                        alt={item.name}
                        className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl object-cover ring-2 ring-orange-50"
                      />
                      <span
                        className={cn(
                          'absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white shadow',
                          item.isVeg ? 'bg-emerald-500' : 'bg-rose-500',
                        )}
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <div>
                        <h4 className="text-base sm:text-lg font-black text-[#1A1A1A] leading-tight">
                          {item.name}
                        </h4>
                        {lineSummary ? (
                          <p className="mt-1 text-xs sm:text-sm font-semibold text-[#E8612C] line-clamp-2">
                            {lineSummary}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-gray-400 line-clamp-1">{item.description}</p>
                        )}
                        <p className="mt-1.5 text-sm font-bold text-gray-400">
                          {formatCurrency(item.price)} each
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50/50 p-1">
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.cartKey)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#E8612C] shadow-sm transition active:scale-90"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-8 text-center text-base font-black text-[#E8612C]">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddLine({ ...item, qty: 1 })}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8612C] text-white shadow-sm transition active:scale-90"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-lg font-black text-[#1A1A1A]">
                            {formatCurrency(item.price * item.qty)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.cartKey)}
                            className="rounded-xl p-2 text-gray-300 transition hover:bg-red-50 hover:text-red-500 active:scale-90"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Summary sidebar */}
          <aside className="shrink-0 border-t border-orange-100 bg-white/95 backdrop-blur-sm lg:w-[400px] lg:border-l lg:border-t-0">
            <div className="sticky top-0 p-5 sm:p-6 lg:p-8 space-y-5">
              <div className="rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50/50 p-4 border border-orange-100">
                <div className="flex items-center gap-2 mb-3">
                  <Tag className="h-4 w-4 text-[#E8612C]" />
                  <span className="text-sm font-black text-gray-700">Promo code</span>
                </div>
                {onCustomerPhoneChange ? (
                  <input
                    type="tel"
                    placeholder="Phone (for limited promos)"
                    value={customerPhone}
                    onChange={(e) => onCustomerPhoneChange(e.target.value)}
                    disabled={promoValidating}
                    className="mb-2 w-full rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm font-semibold placeholder:text-gray-400 focus:border-[#E8612C] focus:outline-none focus:ring-2 focus:ring-[#E8612C]/20 disabled:bg-gray-50"
                  />
                ) : null}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. KIOSK10"
                    value={promoCode}
                    onChange={(e) => onPromoCodeChange(e.target.value.toUpperCase())}
                    disabled={isPromoApplied || promoValidating}
                    className="flex-1 rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm font-bold uppercase placeholder:text-gray-400 focus:border-[#E8612C] focus:outline-none focus:ring-2 focus:ring-[#E8612C]/20 disabled:bg-gray-50"
                  />
                  {isPromoApplied ? (
                    <button
                      type="button"
                      onClick={onRemovePromo}
                      className="rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600 transition hover:bg-red-100"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onApplyPromo}
                      disabled={promoValidating}
                      className="rounded-xl bg-[#E8612C] px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600 active:scale-95 disabled:opacity-60"
                    >
                      {promoValidating ? '…' : 'Apply'}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-gray-100 bg-gray-50/80 p-4">
                <div className="flex justify-between text-sm font-semibold text-gray-500">
                  <span>Subtotal</span>
                  <span className="text-gray-800">{formatCurrency(subtotal)}</span>
                </div>
                {isPromoApplied ? (
                  <div className="flex justify-between text-sm font-semibold text-emerald-600">
                    <span>Promo discount</span>
                    <span>-{formatCurrency(discount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-sm font-semibold text-gray-500">
                  <span>{taxPending || taxUnavailable ? 'Estimated GST' : 'GST'}</span>
                  <span className="text-gray-800">
                    {taxPending ? '…' : taxUnavailable ? '—' : formatCurrency(gst)}
                  </span>
                </div>
                {taxUnavailable && taxError ? (
                  <p className="text-xs font-medium text-amber-700">{taxError}</p>
                ) : null}
                <div className="border-t border-gray-200 pt-3 flex justify-between items-end">
                  <span className="text-base font-black text-gray-800">Grand Total</span>
                  <span className="text-3xl sm:text-4xl font-black text-[#E8612C] leading-none">
                    {taxUnavailable ? '—' : formatCurrency(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onProceed}
                disabled={taxPending || taxUnavailable || cartItems.length === 0}
                className={cn(
                  'flex w-full items-center justify-center gap-2 rounded-2xl py-4 sm:py-5 text-lg font-black disabled:opacity-50',
                  kioskBtnPrimary,
                )}
              >
                {taxUnavailable ? 'Tax unavailable' : taxPending ? 'Calculating tax…' : 'Proceed to Payment'}
                {!taxUnavailable && !taxPending ? <ArrowRight className="h-5 w-5" /> : null}
              </button>

              <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Secure kiosk checkout
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
