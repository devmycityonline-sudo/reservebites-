import { cn } from '@/lib/utils';

type PriceRangePillsProps = {
  value: 'budget' | 'mid' | 'premium' | '';
  onChange: (value: 'budget' | 'mid' | 'premium') => void;
};

const OPTIONS = [
  { value: 'budget' as const, label: 'Budget' },
  { value: 'mid' as const, label: 'Mid-range' },
  { value: 'premium' as const, label: 'Premium' },
];

const PriceRangePills = ({ value, onChange }: PriceRangePillsProps) => (
  <div className="flex flex-wrap gap-2">
    {OPTIONS.map((opt) => (
      <button
        key={opt.value}
        type="button"
        onClick={() => onChange(opt.value)}
        className={cn(
          'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
          value === opt.value
            ? 'border-primary bg-primary text-white'
            : 'border-gray-300 bg-white hover:border-primary/50',
        )}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

export default PriceRangePills;
