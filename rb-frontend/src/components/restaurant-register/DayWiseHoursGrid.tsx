import type { DayKey, OperatingHours } from '@/types/restaurantRegister';

const FULL_DAYS: { key: DayKey; label: string }[] = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

type DayWiseHoursGridProps = {
  value: OperatingHours;
  onChange: (value: OperatingHours) => void;
  showApplyAll?: boolean;
};

const DayWiseHoursGrid = ({ value, onChange, showApplyAll = true }: DayWiseHoursGridProps) => {
  const updateDay = (key: DayKey, patch: Partial<OperatingHours[DayKey]>) => {
    onChange({
      ...value,
      [key]: { ...value[key], ...patch },
    });
  };

  const applyMondayToAll = () => {
    const monday = value.mon;
    const next = { ...value };
    (Object.keys(next) as DayKey[]).forEach((day) => {
      next[day] = { ...monday };
    });
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {showApplyAll ? (
        <button
          type="button"
          onClick={applyMondayToAll}
          className="text-sm font-medium text-primary hover:underline"
        >
          Apply Monday hours to all days
        </button>
      ) : null}
      <div className="space-y-2">
        {FULL_DAYS.map(({ key, label }) => (
          <div
            key={key}
            className="grid gap-2 rounded-xl border border-orange-100 bg-white p-3 sm:grid-cols-[108px_88px_1fr_1fr] sm:items-center"
          >
            <span className="text-sm font-medium">{label}</span>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={value[key].is_open}
                onChange={(e) => updateDay(key, { is_open: e.target.checked })}
                className="rounded border-gray-300"
              />
              {value[key].is_open ? 'Open' : 'Closed'}
            </label>
            <input
              type="time"
              value={value[key].open}
              disabled={!value[key].is_open}
              onChange={(e) => updateDay(key, { open: e.target.value })}
              className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
            />
            <input
              type="time"
              value={value[key].close}
              disabled={!value[key].is_open}
              onChange={(e) => updateDay(key, { close: e.target.value })}
              className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default DayWiseHoursGrid;
