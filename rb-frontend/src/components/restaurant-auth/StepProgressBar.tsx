import { cn } from '@/lib/utils';

const STEPS = [
  { id: 1, label: 'Account' },
  { id: 2, label: 'Restaurant' },
  { id: 3, label: 'Location' },
  { id: 4, label: 'Services' },
  { id: 5, label: 'Documents' },
  { id: 6, label: 'Bank' },
  { id: 7, label: 'Review' },
] as const;

type StepProgressBarProps = {
  currentStep: number;
};

const StepProgressBar = ({ currentStep }: StepProgressBarProps) => (
  <div className="mb-6 overflow-x-auto pb-2">
    <div className="flex min-w-[520px] items-start justify-between px-1">
      {STEPS.map((step, index) => {
        const done = currentStep > step.id;
        const active = currentStep === step.id;
        return (
          <div key={step.id} className="flex flex-1 items-start">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all duration-200',
                  done && 'bg-primary text-primary-foreground',
                  active && 'bg-primary text-primary-foreground ring-4 ring-primary/25',
                  !done && !active && 'border border-orange-100 bg-white text-muted-foreground',
                )}
              >
                {step.id}
              </div>
              <span
                className={cn(
                  'mt-1.5 max-w-[4.5rem] text-center text-[10px] font-medium leading-tight sm:text-xs',
                  active ? 'text-primary' : done ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {step.label}
              </span>
            </div>
            {index < STEPS.length - 1 ? (
              <div
                className={cn(
                  'mx-1 mt-4 h-0.5 flex-1 rounded-full transition-colors',
                  done ? 'bg-primary' : 'bg-border',
                )}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  </div>
);

export default StepProgressBar;
