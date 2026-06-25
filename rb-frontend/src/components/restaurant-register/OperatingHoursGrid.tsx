import { useMemo } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { OperatingHours } from '@/types/restaurantRegister';
import { DAYS, normalizeOperatingHours } from '@/types/restaurantRegister';

type OperatingHoursGridProps = {
  value: OperatingHours;
  onChange: (value: OperatingHours) => void;
  showApplyAll?: boolean;
};

const OperatingHoursGrid = ({ value, onChange, showApplyAll = true }: OperatingHoursGridProps) => {
  const hours = useMemo(() => normalizeOperatingHours(value), [value]);

  const updateDay = (key: keyof OperatingHours, field: 'is_open' | 'open' | 'close', next: string | boolean) => {
    onChange({
      ...hours,
      [key]: {
        ...hours[key],
        [field]: next,
      },
    });
  };

  const applyToAll = () => {
    const monday = hours.mon;
    const next = DAYS.reduce(
      (acc, day) => ({
        ...acc,
        [day.key]: { ...monday },
      }),
      {} as OperatingHours,
    );
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {showApplyAll ? (
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <Checkbox onCheckedChange={() => applyToAll()} />
          Apply Monday hours to all days
        </label>
      ) : null}
      <div className="space-y-2">
        {DAYS.map((day) => (
          <div key={day.key} className="grid grid-cols-[56px_72px_1fr_1fr] items-center gap-2 rounded-lg border p-2">
            <span className="text-sm font-medium">{day.label}</span>
            <div className="flex items-center gap-2">
              <Switch
                checked={hours[day.key].is_open}
                onCheckedChange={(checked) => updateDay(day.key, 'is_open', checked)}
              />
              <span className="text-xs text-gray-500">{hours[day.key].is_open ? 'Open' : 'Closed'}</span>
            </div>
            <div>
              <Label className="sr-only">Open</Label>
              <Input
                type="time"
                value={hours[day.key].open}
                disabled={!hours[day.key].is_open}
                onChange={(event) => updateDay(day.key, 'open', event.target.value)}
              />
            </div>
            <div>
              <Label className="sr-only">Close</Label>
              <Input
                type="time"
                value={hours[day.key].close}
                disabled={!hours[day.key].is_open}
                onChange={(event) => updateDay(day.key, 'close', event.target.value)}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default OperatingHoursGrid;
