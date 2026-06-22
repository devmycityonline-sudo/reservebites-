import { cn } from '@/lib/utils';

type PricePillsProps = {
  value: 'budget' | 'mid' | 'premium' | '';
  onChange: (value: 'budget' | 'mid' | 'premium') => void;
};

const options = [
  { value: 'budget' as const, label: 'Budget (under ₹300)', icon: '💰' },
  { value: 'mid' as const, label: 'Mid-range (₹300–₹700)', icon: '💰💰' },
  { value: 'premium' as const, label: 'Premium (above ₹700)', icon: '💰💰💰' },
];

const PricePills = ({ value, onChange }: PricePillsProps) => (
  <div className="flex flex-col gap-2 sm:flex-row">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        onClick={() => onChange(option.value)}
        className={cn(
          'flex-1 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-all duration-200',
          value === option.value
            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
            : 'border-border bg-white text-foreground hover:border-primary/40',
        )}
      >
        <span className="mr-1">{option.icon}</span>
        {option.label}
      </button>
    ))}
  </div>
);

export default PricePills;
