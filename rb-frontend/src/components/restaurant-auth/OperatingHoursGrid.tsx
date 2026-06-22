import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { DayKey, OperatingHours } from '@/types/restaurantRegister';
import { DAYS } from '@/types/restaurantRegister';

type OperatingHoursGridProps = {
  value: OperatingHours;
  onChange: (value: OperatingHours) => void;
  sameEveryDay: boolean;
  onSameEveryDayChange: (same: boolean) => void;
};

const OperatingHoursGrid = ({ value, onChange, sameEveryDay, onSameEveryDayChange }: OperatingHoursGridProps) => {
  const updateDay = (key: DayKey, field: 'is_open' | 'open' | 'close', next: string | boolean) => {
    onChange({ ...value, [key]: { ...value[key], [field]: next } });
  };

  const applyTimeToOpenDays = (open: string, close: string, openDays: DayKey[]) => {
    const next = { ...value };
    DAYS.forEach(({ key }) => {
      next[key] = openDays.includes(key)
        ? { is_open: true, open, close }
        : { ...value[key], is_open: false };
    });
    onChange(next);
  };

  if (sameEveryDay) {
    const openDays = DAYS.filter((d) => value[d.key].is_open).map((d) => d.key);
    const refDay = value.mon;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3">
          <Label htmlFor="same-hours" className="text-sm font-medium">
            Same hours every day
          </Label>
          <Switch id="same-hours" checked={sameEveryDay} onCheckedChange={onSameEveryDayChange} />
        </div>

        <div className="flex flex-wrap gap-2">
          {DAYS.map((day) => {
            const checked = value[day.key].is_open;
            return (
              <label
                key={day.key}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                  checked ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground',
                )}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(c) => {
                    const keys = c
                      ? [...openDays, day.key]
                      : openDays.filter((k) => k !== day.key);
                    applyTimeToOpenDays(refDay.open, refDay.close, keys);
                  }}
                />
                {day.label}
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">Open time</Label>
            <Input
              type="time"
              value={refDay.open}
              className="mt-1"
              onChange={(e) => applyTimeToOpenDays(e.target.value, refDay.close, openDays)}
            />
          </div>
          <div>
            <Label className="text-xs">Close time</Label>
            <Input
              type="time"
              value={refDay.close}
              className="mt-1"
              onChange={(e) => applyTimeToOpenDays(refDay.open, e.target.value, openDays)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3">
        <Label htmlFor="same-hours-off" className="text-sm font-medium">
          Same hours every day
        </Label>
        <Switch id="same-hours-off" checked={sameEveryDay} onCheckedChange={onSameEveryDayChange} />
      </div>

      <div className="space-y-2">
        {DAYS.map((day) => (
          <div
            key={day.key}
            className={cn(
              'grid grid-cols-[48px_80px_1fr_1fr] items-center gap-2 rounded-lg border p-2 sm:grid-cols-[56px_96px_1fr_1fr]',
              !value[day.key].is_open && 'bg-orange-50/40 opacity-70',
            )}
          >
            <span className="text-sm font-medium">{day.label}</span>
            <div className="flex items-center gap-1.5">
              <Switch
                checked={value[day.key].is_open}
                onCheckedChange={(c) => updateDay(day.key, 'is_open', c)}
              />
              <span className="text-[10px] text-muted-foreground">{value[day.key].is_open ? 'Open' : 'Closed'}</span>
            </div>
            <Input
              type="time"
              value={value[day.key].open}
              disabled={!value[day.key].is_open}
              onChange={(e) => updateDay(day.key, 'open', e.target.value)}
            />
            <Input
              type="time"
              value={value[day.key].close}
              disabled={!value[day.key].is_open}
              onChange={(e) => updateDay(day.key, 'close', e.target.value)}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default OperatingHoursGrid;
