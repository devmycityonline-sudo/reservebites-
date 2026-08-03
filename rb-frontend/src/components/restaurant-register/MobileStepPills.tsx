import { motion } from 'framer-motion';

import DocumentsChecklist, {
  type DocCompletionStatus,
} from '@/components/restaurant-register/DocumentsChecklist';
import { PARTNER_STEPS, TOTAL_REGISTER_STEPS } from '@/constants/restaurantPartnerImages';
import { cn } from '@/lib/utils';

type MobileStepPillsProps = {
  activeStep: number;
  completedSteps?: number[];
  docCompletion?: Record<string, DocCompletionStatus>;
  onStepClick?: (step: number) => void;
};

const SHORT = ['Info', 'Menu', 'Docs'];

const MobileStepPills = ({
  activeStep,
  completedSteps = [],
  docCompletion = {},
  onStepClick,
}: MobileStepPillsProps) => {
  const progress = ((activeStep - 1) / (TOTAL_REGISTER_STEPS - 1)) * 100;

  return (
    <div className="sticky top-0 z-40 border-b border-orange-100 bg-white/95 backdrop-blur-md lg:hidden">
      <div className="h-1 bg-orange-100">
        <motion.div
          className="h-full bg-gradient-to-r from-primary to-orange-400"
          animate={{ width: `${Math.max(progress, 8)}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>
      <div className="flex gap-2 overflow-x-auto px-4 py-3 scrollbar-none">
        {PARTNER_STEPS.map((step, i) => {
          const done = completedSteps.includes(step.id);
          const active = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onStepClick?.(step.id)}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all duration-200',
                active && 'scale-105 bg-primary text-white shadow-md shadow-primary/25',
                !active && done && 'border border-green-200 bg-green-50 text-green-700',
                !active && !done && 'border border-orange-200 bg-white text-muted-foreground',
              )}
            >
              {done && !active ? '✓ ' : ''}
              {i + 1} {SHORT[i]}
            </button>
          );
        })}
      </div>
      {activeStep >= 2 ? (
        <div className="border-t border-orange-50 px-4 pb-3 pt-2">
          <DocumentsChecklist completed={docCompletion} compact />
        </div>
      ) : null}
    </div>
  );
};

export default MobileStepPills;
