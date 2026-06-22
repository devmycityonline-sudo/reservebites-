import { cn } from '@/lib/utils';
import { SERVICE_TYPE_OPTIONS } from '@/types/restaurantRegister';

type ServiceTypeChipsProps = {
  value: string[];
  onChange: (value: string[]) => void;
};

const ServiceTypeChips = ({ value, onChange }: ServiceTypeChipsProps) => {
  const toggle = (item: string) => {
    if (value.includes(item)) {
      onChange(value.filter((entry) => entry !== item));
      return;
    }
    onChange([...value, item]);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {SERVICE_TYPE_OPTIONS.map((item) => (
        <button
          key={item.value}
          type="button"
          onClick={() => toggle(item.value)}
          className={cn(
            'rounded-full border px-3 py-1.5 text-sm transition-colors',
            value.includes(item.value)
              ? 'border-[#FF4500] bg-orange-50 text-[#FF4500]'
              : 'border-gray-200 bg-white text-gray-700 hover:border-orange-200',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export default ServiceTypeChips;
