import { ChevronUp, ShoppingBag } from 'lucide-react';

import { posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import type { PosSessionPhase } from '@/types/pos';

type PosMobileOrderBarProps = {
  itemCount: number;
  grandTotal: number;
  orderLabel?: string | null;
  phase: PosSessionPhase;
  onOpen: () => void;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const PosMobileOrderBar = ({
  itemCount,
  grandTotal,
  orderLabel,
  phase,
  onOpen,
}: PosMobileOrderBarProps) => (
  <div className="fixed inset-x-0 bottom-0 z-40 border-t border-orange-100 bg-white/95 px-3 py-2.5 shadow-[0_-4px_24px_rgba(0,0,0,0.08)] backdrop-blur-sm pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:hidden">
    <button
      type="button"
      onClick={onOpen}
      className={cn('flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-white', posPrimaryBtn)}
    >
      <div className="flex min-w-0 items-center gap-3 text-left">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/20">
          <ShoppingBag className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold opacity-90">
            {orderLabel ?? (phase === 'idle' ? 'Order panel' : 'Current order')}
          </p>
          <p className="text-sm font-bold">
            {itemCount > 0 ? `${itemCount} item${itemCount === 1 ? '' : 's'} · ` : ''}
            {formatRupee(grandTotal)}
          </p>
        </div>
      </div>
      <ChevronUp className="h-5 w-5 shrink-0 opacity-90" />
    </button>
  </div>
);

export default PosMobileOrderBar;
