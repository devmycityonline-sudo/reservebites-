import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

const emojiMap: Record<string, string> = {
  dine_in: '🍽',
  takeaway: '📦',
  drive_through: '🚗',
  delivery: '🛵',
};

type ServiceCardProps = {
  value: string;
  label: string;
  description: string;
  selected: boolean;
  onToggle: () => void;
};

const ServiceCard = ({ value, label, description, selected, onToggle }: ServiceCardProps) => (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'relative flex min-h-[80px] flex-col rounded-xl border p-3 text-left transition-all duration-200',
        selected
          ? 'border-2 border-primary bg-primary/5'
          : 'border border-border bg-white hover:border-primary/30',
      )}
    >
      {selected ? (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3 w-3" />
        </span>
      ) : null}
      <span className="text-lg leading-none">{emojiMap[value] ?? '🍽'}</span>
      <p className="mt-1 text-sm font-semibold text-foreground">{label}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{description}</p>
    </button>
);

export default ServiceCard;
