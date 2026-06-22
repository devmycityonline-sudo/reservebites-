import { cn } from '@/lib/utils';

type StepProgressBarProps = {
  currentStep: number;
};

const steps = ['Account', 'Restaurant', 'Branches'];

const StepProgressBar = ({ currentStep }: StepProgressBarProps) => (
  <div className="mb-8 flex items-center justify-center gap-2">
    {steps.map((label, index) => {
      const stepNumber = index + 1;
      const isActive = currentStep === stepNumber;
      const isComplete = currentStep > stepNumber;
      return (
        <div key={label} className="flex items-center gap-2">
          <div
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold',
              isComplete && 'bg-green-500 text-white',
              isActive && 'bg-[#FF4500] text-white',
              !isActive && !isComplete && 'bg-gray-200 text-gray-500',
            )}
          >
            {stepNumber}
          </div>
          <span className={cn('hidden text-sm sm:inline', isActive ? 'font-semibold text-gray-900' : 'text-gray-500')}>
            {label}
          </span>
          {index < steps.length - 1 ? <div className="mx-2 hidden h-px w-8 bg-gray-200 sm:block" /> : null}
        </div>
      );
    })}
  </div>
);

export default StepProgressBar;
