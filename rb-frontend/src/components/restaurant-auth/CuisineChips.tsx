import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';
import { CUISINE_OPTIONS } from '@/types/restaurantRegister';

type CuisineChipsProps = {
  value: string[];
  onChange: (value: string[]) => void;
};

const CuisineChips = ({ value, onChange }: CuisineChipsProps) => {
  const toggle = (item: string) => {
    onChange(value.includes(item) ? value.filter((v) => v !== item) : [...value, item]);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {CUISINE_OPTIONS.map((item) => {
        const selected = value.includes(item);
        return (
          <button
            key={item}
            type="button"
            onClick={() => toggle(item)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition-all duration-200 active:scale-95',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-white text-muted-foreground hover:border-primary/40',
            )}
          >
            {selected ? <Check className="h-3.5 w-3.5" /> : null}
            {item}
          </button>
        );
      })}
    </div>
  );
};

export default CuisineChips;
