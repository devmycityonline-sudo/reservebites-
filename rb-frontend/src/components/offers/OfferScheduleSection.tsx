import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { WEEKDAY_OPTIONS, type OfferScheduleMode } from '@/lib/offerSchedule';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/services/offerService';

type Props = {
  mode: OfferScheduleMode;
  startDate: string;
  endDate: string;
  specificDates: string[];
  daysOfWeek: string[];
  restrictTime: boolean;
  timeStart: string;
  timeEnd: string;
  onChange: (patch: Partial<Props>) => void;
};

const fieldRow2 = 'grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-x-6';

export default function OfferScheduleSection(props: Props) {
  const {
    mode,
    startDate,
    endDate,
    specificDates,
    daysOfWeek,
    restrictTime,
    timeStart,
    timeEnd,
    onChange,
  } = props;

  const toggleDay = (day: string, checked: boolean) => {
    const next = checked ? [...daysOfWeek, day] : daysOfWeek.filter((d) => d !== day);
    onChange({ daysOfWeek: next });
  };

  const addSpecificDate = (value: string) => {
    if (!value || specificDates.includes(value)) return;
    onChange({ specificDates: [...specificDates, value].sort() });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Schedule mode</Label>
        <Select value={mode} onValueChange={(v) => onChange({ mode: v as OfferScheduleMode })}>
          <SelectTrigger className="rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="always_on">Always on (within optional bounds)</SelectItem>
            <SelectItem value="date_range">Date range</SelectItem>
            <SelectItem value="single_dates">Specific dates only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {mode === 'date_range' ? (
        <div className={fieldRow2}>
          <div className="space-y-2">
            <Label>Starts</Label>
            <Input
              type="datetime-local"
              value={toDateTimeLocalValue(startDate)}
              onChange={(e) => onChange({ startDate: fromDateTimeLocalValue(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <Label>Ends</Label>
            <Input
              type="datetime-local"
              value={toDateTimeLocalValue(endDate)}
              onChange={(e) => onChange({ endDate: fromDateTimeLocalValue(e.target.value) })}
            />
          </div>
        </div>
      ) : null}

      {mode === 'single_dates' ? (
        <div className="space-y-2">
          <Label>Festival / one-off dates</Label>
          <Input
            type="date"
            onChange={(e) => {
              if (e.target.value) addSpecificDate(e.target.value);
              e.target.value = '';
            }}
          />
          <div className="flex flex-wrap gap-2">
            {specificDates.map((d) => (
              <button
                key={d}
                type="button"
                className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-[#E8471A]"
                onClick={() => onChange({ specificDates: specificDates.filter((x) => x !== d) })}
              >
                {d} ×
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label>Restrict to weekdays (optional)</Label>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_OPTIONS.map((day) => (
            <label
              key={day.value}
              className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-white px-2 py-1 text-xs"
            >
              <Checkbox
                checked={daysOfWeek.includes(day.value)}
                onCheckedChange={(c) => toggleDay(day.value, Boolean(c))}
              />
              {day.label}
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500">Leave empty to allow every day.</p>
      </div>

      <label className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3 text-sm">
        <span className="font-medium text-slate-700">Restrict to time window</span>
        <Switch checked={restrictTime} onCheckedChange={(c) => onChange({ restrictTime: c })} />
      </label>

      {restrictTime ? (
        <div className={fieldRow2}>
          <div className="space-y-2">
            <Label>From</Label>
            <Input type="time" value={timeStart} onChange={(e) => onChange({ timeStart: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Until</Label>
            <Input type="time" value={timeEnd} onChange={(e) => onChange({ timeEnd: e.target.value })} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
