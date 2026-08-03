import { Check } from 'lucide-react';
import { motion } from 'framer-motion';

import DocumentsChecklist, {
  type DocCompletionStatus,
} from '@/components/restaurant-register/DocumentsChecklist';
import { PARTNER_STEPS } from '@/constants/restaurantPartnerImages';
import { cn } from '@/lib/utils';

type SidebarTrackerProps = {
  activeStep: number;
  completedSteps: number[];
  docCompletion: Record<string, DocCompletionStatus>;
  onStepClick?: (step: number) => void;
  onContinue?: () => void;
};

const SidebarTracker = ({
  activeStep,
  completedSteps,
  docCompletion,
  onStepClick,
  onContinue,
}: SidebarTrackerProps) => {
  return (
    <aside className="sticky top-0 hidden h-screen w-[280px] shrink-0 flex-col self-start overflow-hidden border-r border-orange-100 bg-white/95 backdrop-blur-sm lg:flex">
      <div className="shrink-0 border-b border-orange-100 px-5 py-5">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-orange-500 text-xs font-bold text-white shadow-md shadow-primary/20">
            RB
          </span>
          <div>
            <span className="font-heading font-bold">ReserveBites</span>
            <p className="text-[10px] font-medium uppercase tracking-wider text-primary">Partner</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Complete your registration</p>
      </div>

      <nav className="relative min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div
          className="pointer-events-none absolute left-[30px] top-8 w-0.5 bg-orange-100"
          style={{ height: `${PARTNER_STEPS.length * 68}px` }}
        />

        {PARTNER_STEPS.map((step, index) => {
          const done = completedSteps.includes(step.id);
          const active = activeStep === step.id;
          const reachable = step.id <= Math.max(activeStep, ...completedSteps, 1);

          return (
            <motion.button
              key={step.id}
              type="button"
              onClick={() => reachable && onStepClick?.(step.id)}
              whileHover={reachable ? { x: 2 } : undefined}
              className={cn(
                'relative mb-1 flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors last:mb-0',
                active && 'bg-gradient-to-r from-orange-50 to-transparent',
                !reachable && 'cursor-default opacity-60',
              )}
            >
              <span
                className={cn(
                  'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm transition-all duration-300',
                  done && 'bg-primary text-white shadow-md shadow-primary/25',
                  active && !done && 'border-2 border-primary bg-white shadow-sm',
                  !done && !active && 'border border-orange-100 bg-white text-gray-500',
                )}
              >
                {done ? <Check className="h-4 w-4" /> : step.icon}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={cn('text-sm leading-tight', active ? 'font-bold text-foreground' : 'font-medium')}>
                  {step.title}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {done ? 'Edit details ›' : step.subtitle || `Step ${index + 1}`}
                </p>
                {active && step.id === 2 && onContinue ? (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onContinue();
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && onContinue()}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Continue →
                  </span>
                ) : null}
              </div>
            </motion.button>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-orange-100 bg-gradient-to-t from-orange-50/40 to-white px-4 py-4">
        <DocumentsChecklist completed={docCompletion} />
      </div>
    </aside>
  );
};

export default SidebarTracker;
