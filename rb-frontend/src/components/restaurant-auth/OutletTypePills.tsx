import { cn } from '@/lib/utils';

type OutletType = 'pure_veg' | 'non_veg' | 'both' | '';

type OutletTypePillsProps = {
  value: OutletType;
  onChange: (value: OutletType) => void;
};

const OPTIONS = [
  { value: 'pure_veg' as const, label: '🌱 Pure Veg' },
  { value: 'non_veg' as const, label: '🍖 Non-Veg' },
  { value: 'both' as const, label: '🍽 Both' },
];

const OutletTypePills = ({ value, onChange }: OutletTypePillsProps) => (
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
            : 'border-gray-300 bg-white text-foreground hover:border-primary/50',
        )}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

export default OutletTypePills;
