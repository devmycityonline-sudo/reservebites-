import { Clock, Coffee, User } from 'lucide-react';

import { usePosSession } from '@/context/PosSessionContext';
import { POS_ORANGE, posActivePill } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import { POS_ORDER_TYPE_META, POS_PHASE_LABEL } from '@/types/pos';
import type { PosOrderType } from '@/types/pos';

type PosTopBarProps = {
  branchName?: string | null;
  staffName?: string | null;
};

const ORDER_TYPES: PosOrderType[] = ['dine_in', 'takeaway', 'drive_through', 'delivery'];

const PosTopBar = ({ branchName, staffName }: PosTopBarProps) => {
  const { orderType, setOrderType, phase } = usePosSession();
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-orange-100 bg-white px-4 shadow-sm">
      <div className="flex items-center gap-2.5">
        <Coffee className="h-5 w-5" style={{ color: POS_ORANGE }} />
        <div>
          <span className="text-base font-bold" style={{ color: POS_ORANGE }}>
            ReserveBites POS
          </span>
          {branchName ? (
            <p className="text-[10px] font-medium text-slate-500">{branchName}</p>
          ) : null}
        </div>
      </div>

      <div className="max-w-[50vw] overflow-x-auto">
        <div className="flex items-center gap-1 rounded-xl border border-orange-100 bg-orange-50/50 p-1">
          {ORDER_TYPES.map((type) => {
            const meta = POS_ORDER_TYPE_META[type];
            const active = orderType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setOrderType(type)}
                className={cn(
                  'shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all sm:px-4',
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

      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#FF5722]">
          {POS_PHASE_LABEL[phase]}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <Clock className="h-3.5 w-3.5" />
          {time}
        </span>
        {staffName ? (
          <span className="hidden items-center gap-1 sm:flex">
            <User className="h-3.5 w-3.5" />
            {staffName}
          </span>
        ) : null}
      </div>
    </header>
  );
};

export default PosTopBar;
