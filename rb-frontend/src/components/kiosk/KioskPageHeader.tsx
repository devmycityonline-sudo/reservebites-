import { ChevronLeft, ShoppingBag } from 'lucide-react';
import type { ReactNode } from 'react';

import { KioskStepIndicator } from '@/components/kiosk/KioskStepIndicator';

type KioskPageHeaderProps = {
  title: string;
  backLabel?: string;
  onBack?: () => void;
  currentScreen?: number;
  showSteps?: boolean;
  rightSlot?: ReactNode;
  cartCount?: number;
  onCartClick?: () => void;
};

export function KioskPageHeader({
  title,
  backLabel = 'Back',
  onBack,
  currentScreen,
  showSteps = false,
  rightSlot,
  cartCount = 0,
  onCartClick,
}: KioskPageHeaderProps) {
  return (
    <header className="shrink-0 border-b border-orange-100/80 bg-white/90 backdrop-blur-md shadow-sm">
      <div className="flex h-14 sm:h-16 items-center justify-between gap-3 px-4 sm:px-6">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex min-w-[88px] items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-gray-600 transition hover:bg-orange-50 hover:text-[#E8612C] active:scale-95"
          >
            <ChevronLeft className="h-5 w-5 shrink-0" />
            <span className="truncate">{backLabel}</span>
          </button>
        ) : (
          <div className="min-w-[88px]" />
        )}

        <div className="flex flex-1 flex-col items-center gap-1 min-w-0">
          <h2 className="truncate text-base sm:text-lg font-black text-[#1A1A1A]">{title}</h2>
          {showSteps && currentScreen ? (
            <KioskStepIndicator currentScreen={currentScreen} />
          ) : null}
        </div>

        <div className="flex min-w-[88px] items-center justify-end gap-2">
          {rightSlot}
          {onCartClick ? (
            <button
              type="button"
              onClick={onCartClick}
              className="relative rounded-full bg-orange-50 p-2.5 text-[#E8612C] transition hover:bg-orange-100 active:scale-95"
            >
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#E8612C] text-[10px] font-black text-white">
                  {cartCount}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
