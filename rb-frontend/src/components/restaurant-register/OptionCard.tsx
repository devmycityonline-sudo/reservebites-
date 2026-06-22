import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

type OptionCardProps = {
  emoji: string;
  title: string;
  subtitle?: string;
  selected: boolean;
  onClick: () => void;
  multi?: boolean;
};

const OptionCard = ({ emoji, title, subtitle, selected, onClick, multi }: OptionCardProps) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'relative w-full rounded-lg border px-5 py-4 text-left transition-all duration-200',
      selected
        ? 'border-l-4 border-l-primary border-y-gray-200 border-r-gray-200 bg-primary/5'
        : 'border-gray-200 bg-white hover:border-gray-300',
    )}
  >
    {selected && multi ? (
      <span className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
        <Check className="h-3 w-3" />
      </span>
    ) : null}
    <div className="flex items-start gap-3">
      <span className="text-2xl leading-none">{emoji}</span>
      <div>
        <p className="text-base font-semibold text-foreground">{title}</p>
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
    </div>
  </button>
);

export default OptionCard;
