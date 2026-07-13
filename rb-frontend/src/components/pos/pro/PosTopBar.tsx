import { Clock, Coffee, HelpCircle, PauseCircle, User } from 'lucide-react';

import { usePosSession } from '@/context/PosSessionContext';
import { POS_ORANGE, posActivePill } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import { POS_ORDER_TYPE_META, POS_PHASE_LABEL } from '@/types/pos';
import type { PosOrderType } from '@/types/pos';

type PosTopBarProps = {
  branchName?: string | null;
  staffName?: string | null;
  heldOrderCount?: number;
  onOpenHeldOrders?: () => void;
  onOpenShortcutsHelp?: () => void;
};

const ORDER_TYPES: PosOrderType[] = ['dine_in', 'takeaway', 'drive_through', 'delivery'];

const PosTopBar = ({ branchName, staffName, heldOrderCount = 0, onOpenHeldOrders, onOpenShortcutsHelp }: PosTopBarProps) => {
  const { orderType, setOrderType, phase } = usePosSession();
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <header className="z-30 flex shrink-0 flex-col gap-2 border-b border-orange-100 bg-white px-3 py-2 shadow-sm sm:px-4 lg:h-14 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:py-0">
      <div className="flex items-center justify-between gap-2 lg:justify-start">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <Coffee className="h-5 w-5 shrink-0" style={{ color: POS_ORANGE }} />
          <div className="min-w-0">
            <span className="block truncate text-base font-bold sm:text-lg" style={{ color: POS_ORANGE }}>
              ReserveBites POS
            </span>
            {branchName ? (
              <p className="truncate text-xs font-medium text-slate-500 sm:text-sm">{branchName}</p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenShortcutsHelp ? (
            <button
              type="button"
              onClick={onOpenShortcutsHelp}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-[#FF5722]/40 hover:text-[#FF5722] lg:hidden"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          ) : null}
          {onOpenHeldOrders ? (
            <button
              type="button"
              onClick={onOpenHeldOrders}
              className="relative flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 lg:hidden"
            >
              <PauseCircle className="h-3 w-3" />
              {heldOrderCount > 0 ? (
                <span className="inline-flex min-w-[1rem] items-center justify-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">
                  {heldOrderCount}
                </span>
              ) : null}
            </button>
          ) : null}
          <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#FF5722] lg:hidden">
            {POS_PHASE_LABEL[phase]}
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto lg:max-w-[50vw] lg:flex-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max min-w-full items-center gap-1 rounded-xl border border-orange-100 bg-orange-50/50 p-1 sm:min-w-0 sm:w-auto">
          {ORDER_TYPES.map((type) => {
            const meta = POS_ORDER_TYPE_META[type];
            const active = orderType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setOrderType(type)}
                className={cn(
                  'shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition-all sm:px-4 sm:py-2.5 sm:text-sm md:px-5',
                  active
                    ? posActivePill
                    : 'text-slate-600 hover:bg-white hover:text-[#FF5722]',
                )}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="hidden shrink-0 items-center gap-3 text-xs text-slate-500 lg:flex">
        {onOpenShortcutsHelp ? (
          <button
            type="button"
            onClick={onOpenShortcutsHelp}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-[#FF5722]/40 hover:text-[#FF5722]"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        ) : null}
        {onOpenHeldOrders ? (
          <button
            type="button"
            onClick={onOpenHeldOrders}
            className="relative flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800 hover:bg-amber-100"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            Held
            {heldOrderCount > 0 ? (
              <span className="ml-1 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">
                {heldOrderCount}
              </span>
            ) : null}
          </button>
        ) : null}
        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#FF5722]">
          {POS_PHASE_LABEL[phase]}
        </span>
        <span className="flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {time}
        </span>
        {staffName ? (
          <span className="flex max-w-[120px] items-center gap-1 truncate xl:max-w-none">
            <User className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{staffName}</span>
          </span>
        ) : null}
      </div>
    </header>
  );
};

export default PosTopBar;
