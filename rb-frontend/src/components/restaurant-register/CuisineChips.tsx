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
              'rounded-full border px-4 py-2 text-sm font-medium transition-all duration-150',
              selected
                ? 'border-primary bg-primary text-white'
                : 'border-gray-300 bg-white text-foreground hover:border-gray-400',
            )}
          >
            {item}
          </button>
        );
      })}
    </div>
  );
};

export default CuisineChips;
