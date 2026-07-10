import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

const STEPS = [
  { id: 3, label: 'Menu' },
  { id: 4, label: 'Cart' },
  { id: 5, label: 'Pay' },
  { id: 6, label: 'Done' },
] as const;

type KioskStepIndicatorProps = {
  currentScreen: number;
};

export function KioskStepIndicator({ currentScreen }: KioskStepIndicatorProps) {
  return (
    <div className="flex items-center justify-center gap-1 sm:gap-2">
      {STEPS.map((step, index) => {
        const done = currentScreen > step.id;
        const active = currentScreen === step.id;
        return (
          <div key={step.id} className="flex items-center gap-1 sm:gap-2">
            <div
              className={cn(
                'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] sm:text-xs font-bold transition-all',
                active && 'bg-[#E8612C] text-white shadow-md shadow-orange-500/25',
                done && !active && 'bg-emerald-50 text-emerald-700',
                !active && !done && 'bg-gray-100 text-gray-400',
              )}
            >
              {done && !active ? (
                <Check className="h-3 w-3" />
              ) : (
                <span
                  className={cn(
                    'flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black',
                    active ? 'bg-white/25' : 'bg-white',
                  )}
                >
                  {index + 1}
                </span>
              )}
              <span className="hidden sm:inline">{step.label}</span>
            </div>
            {index < STEPS.length - 1 ? (
              <div
                className={cn(
                  'h-0.5 w-3 sm:w-6 rounded-full',
                  currentScreen > step.id ? 'bg-emerald-300' : 'bg-gray-200',
                )}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
