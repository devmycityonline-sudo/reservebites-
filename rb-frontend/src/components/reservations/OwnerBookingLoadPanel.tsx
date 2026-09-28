import { addDays, format, parseISO } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

import { useBranchBookingLoadRange } from '@/hooks/useReservations';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { BookingLoadDay, BookingLoadSlot } from '@/types/reservation';

type OwnerBookingLoadPanelProps = {
  restaurantId: number;
  branchId: number;
};

function formatSlotTime(value?: string) {
  if (!value) return '—';
  return value.slice(0, 5);
}

function slotOccupancyLabel(slot: BookingLoadSlot) {
  if (
    (slot.unavailable_reason === 'no_seating' || slot.seating_configured === false) &&
    (slot.is_full || (slot.remaining_capacity ?? 0) <= 0)
  ) {
    return { primary: 'Seating not configured', tone: 'muted' as const };
  }
  const booked = slot.booked_count ?? 0;
  const max = slot.max_capacity ?? 0;
  const left = slot.remaining_capacity ?? 0;
  if (slot.is_full || left <= 0) {
    return {
      primary: `${booked} of ${max} table-units booked`,
      secondary: 'Full',
      tone: 'full' as const,
    };
  }
  return {
    primary: `${booked} of ${max} table-units booked`,
    secondary: `${left} table-unit${left === 1 ? '' : 's'} free`,
    tone: left <= 2 ? ('tight' as const) : ('ok' as const),
  };
}

function dayFillTone(day: BookingLoadDay) {
  const max = day.day_rollup?.max_units ?? 0;
  const booked = day.day_rollup?.booked_units ?? 0;
  if (max <= 0) return 'muted' as const;
  const ratio = booked / max;
  if (ratio >= 1) return 'full' as const;
  if (ratio >= 0.7) return 'tight' as const;
  if (booked > 0) return 'ok' as const;
  return 'empty' as const;
}

export default function OwnerBookingLoadPanel({
  restaurantId,
  branchId,
}: OwnerBookingLoadPanelProps) {
  const [weekStart, setWeekStart] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [selectedDate, setSelectedDate] = useState(weekStart);

  const weekEnd = useMemo(
    () => format(addDays(parseISO(weekStart), 6), 'yyyy-MM-dd'),
    [weekStart],
  );

  const { data, isLoading, isFetching, isError, error } = useBranchBookingLoadRange(
    restaurantId,
    branchId,
    weekStart,
    weekEnd,
  );

  const days = data?.days ?? [];

  useEffect(() => {
    if (!days.length) return;
    const inWeek = days.some((day) => day.date === selectedDate);
    if (!inWeek) setSelectedDate(days[0].date);
  }, [days, selectedDate]);

  const selectedDay = days.find((day) => day.date === selectedDate) ?? days[0];
  const rollup = selectedDay?.day_rollup;
  const slots = selectedDay?.slots ?? [];

  const shiftWeek = (delta: number) => {
    const nextStart = format(addDays(parseISO(weekStart), delta * 7), 'yyyy-MM-dd');
    setWeekStart(nextStart);
    setSelectedDate(nextStart);
  };

  if (!restaurantId || !branchId) {
    return (
      <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">
        Select a branch to view booking load.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div>
          <p className="text-sm font-semibold text-slate-900">Week occupancy</p>
          <p className="text-xs text-slate-500">
            {format(parseISO(weekStart), 'd MMM')} – {format(parseISO(weekEnd), 'd MMM yyyy')}
            {isFetching && !isLoading ? ' · Updating…' : ''}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" className="h-8 px-2" onClick={() => shiftWeek(-1)}>
            <ChevronLeft className="h-4 w-4" />
            <span className="sr-only">Previous week</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => {
              const today = format(new Date(), 'yyyy-MM-dd');
              setWeekStart(today);
              setSelectedDate(today);
            }}
          >
            This week
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8 px-2" onClick={() => shiftWeek(1)}>
            <ChevronRight className="h-4 w-4" />
            <span className="sr-only">Next week</span>
          </Button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        {data?.capacity_note ||
          'Occupancy uses table-units (same inventory math as customer booking). It does not mean how many parties of every size can still book.'}
      </p>

      {isLoading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading booking load…
        </div>
      ) : null}

      {isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {(error as Error)?.message || 'Could not load booking occupancy.'}
        </div>
      ) : null}

      {!isLoading && !isError && days.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {days.map((day) => {
            const tone = dayFillTone(day);
            const selected = day.date === selectedDay?.date;
            const r = day.day_rollup;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={cn(
                  'rounded-xl border px-2.5 py-2.5 text-left transition',
                  selected
                    ? 'border-[#f05a28] bg-[#fff7f4] shadow-sm ring-1 ring-[#f05a28]/30'
                    : 'border-slate-200 bg-white hover:border-[#f8ddd3] hover:bg-[#fffaf8]',
                )}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {format(parseISO(day.date), 'EEE')}
                </p>
                <p className="text-sm font-bold text-slate-900">{format(parseISO(day.date), 'd MMM')}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-700">
                  {r.max_units > 0
                    ? `${r.booked_units} of ${r.max_units} table-units`
                    : 'No slots'}
                </p>
                <span
                  className={cn(
                    'mt-1.5 inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                    tone === 'full' && 'bg-rose-100 text-rose-800',
                    tone === 'tight' && 'bg-amber-100 text-amber-900',
                    tone === 'ok' && 'bg-emerald-100 text-emerald-800',
                    tone === 'empty' && 'bg-slate-100 text-slate-600',
                    tone === 'muted' && 'bg-slate-100 text-slate-500',
                  )}
                >
                  {tone === 'full'
                    ? 'Full'
                    : tone === 'tight'
                      ? 'Busy'
                      : tone === 'ok'
                        ? 'Bookings'
                        : tone === 'empty'
                          ? 'Open'
                          : 'N/A'}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {!isLoading && !isError && selectedDay ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {format(parseISO(selectedDay.date), 'EEEE, d MMM yyyy')}
            </p>
            {rollup ? (
              <>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {rollup.booked_units} of {rollup.max_units} table-units booked
                </p>
                <p className="text-sm text-slate-600">
                  {rollup.remaining_units} table-unit{rollup.remaining_units === 1 ? '' : 's'} free
                  across all slots
                </p>
              </>
            ) : null}
          </div>

          {selectedDay.message && slots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 py-10 text-center">
              <CalendarDays className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">{selectedDay.message}</p>
            </div>
          ) : null}

          {slots.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="hidden border-b border-slate-100 bg-slate-50/90 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:grid sm:grid-cols-[7rem_1fr_auto]">
                <span>Time</span>
                <span>Occupancy</span>
                <span className="text-right">Status</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {slots.map((slot) => {
                  const label = slotOccupancyLabel(slot);
                  return (
                    <li
                      key={`${slot.start_time}-${slot.end_time ?? ''}`}
                      className="flex flex-col gap-1 px-4 py-3 sm:grid sm:grid-cols-[7rem_1fr_auto] sm:items-center sm:gap-3"
                    >
                      <div className="font-semibold tabular-nums text-slate-900">
                        {formatSlotTime(slot.start_time)}
                        {slot.end_time ? (
                          <span className="font-normal text-slate-400">
                            –{formatSlotTime(slot.end_time)}
                          </span>
                        ) : null}
                      </div>
                      <div>
                        <p className="text-sm text-slate-800">{label.primary}</p>
                        {label.secondary ? (
                          <p className="text-xs text-slate-500">{label.secondary}</p>
                        ) : null}
                      </div>
                      <span
                        className={cn(
                          'inline-flex w-fit rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide sm:justify-self-end',
                          label.tone === 'full' && 'bg-rose-100 text-rose-800',
                          label.tone === 'tight' && 'bg-amber-100 text-amber-900',
                          label.tone === 'ok' && 'bg-emerald-100 text-emerald-800',
                          label.tone === 'muted' && 'bg-slate-100 text-slate-600',
                        )}
                      >
                        {label.tone === 'full'
                          ? 'Full'
                          : label.tone === 'tight'
                            ? 'Almost full'
                            : label.tone === 'muted'
                              ? 'N/A'
                              : 'Open'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
