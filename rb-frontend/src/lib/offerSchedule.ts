export type OfferScheduleMode = 'always_on' | 'date_range' | 'single_dates';

export type OfferSchedule = {
  mode: OfferScheduleMode;
  timezone: string;
  date_range: { start: string | null; end: string | null };
  specific_dates: string[];
  days_of_week: string[];
  all_day: boolean;
  time_windows: Array<{ start: string; end: string }>;
};

export const WEEKDAY_OPTIONS = [
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
  { value: 'sunday', label: 'Sun' },
] as const;

export function defaultOfferSchedule(startIso: string, endIso: string): OfferSchedule {
  return {
    mode: 'date_range',
    timezone: 'Asia/Kolkata',
    date_range: { start: startIso, end: endIso },
    specific_dates: [],
    days_of_week: [],
    all_day: true,
    time_windows: [{ start: '18:00', end: '21:00' }],
  };
}

export function buildScheduleFromForm(input: {
  mode: OfferScheduleMode;
  startDate: string;
  endDate: string;
  specificDates: string[];
  daysOfWeek: string[];
  restrictTime: boolean;
  timeStart: string;
  timeEnd: string;
}): OfferSchedule {
  return {
    mode: input.mode,
    timezone: 'Asia/Kolkata',
    date_range: {
      start: input.mode === 'date_range' ? input.startDate : null,
      end: input.mode === 'date_range' ? input.endDate : null,
    },
    specific_dates: input.mode === 'single_dates' ? input.specificDates : [],
    days_of_week: input.daysOfWeek,
    all_day: !input.restrictTime,
    time_windows: input.restrictTime ? [{ start: input.timeStart, end: input.timeEnd }] : [],
  };
}

export function parseScheduleToForm(
  schedule: OfferSchedule | undefined,
  fallback: { startDate: string; endDate: string; allDay: boolean },
) {
  const blob = schedule?.mode
    ? schedule
    : defaultOfferSchedule(fallback.startDate, fallback.endDate);
  return {
    mode: blob.mode,
    startDate: blob.date_range?.start || fallback.startDate,
    endDate: blob.date_range?.end || fallback.endDate,
    specificDates: blob.specific_dates ?? [],
    daysOfWeek: blob.days_of_week ?? [],
    restrictTime: blob.all_day === false,
    timeStart: blob.time_windows?.[0]?.start ?? '18:00',
    timeEnd: blob.time_windows?.[0]?.end ?? '21:00',
  };
}
