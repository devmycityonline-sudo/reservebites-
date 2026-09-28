import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useBranchTimeSlots, useStaffBranchTimeSlots } from '@/hooks/useReservations';
import { filterBookableReservationSlots, formatSlotCapacityLabel, DEFAULT_BUSINESS_TIMEZONE } from '@/lib/reservationSlots';
import { cn } from '@/lib/utils';
import type { TimeSlot } from '@/types/reservation';

function formatTimeLabel(time: string) {
  const [hours, minutes] = time.split(':');
  const hour = Number(hours);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minutes} ${suffix}`;
}

function normalizeTimeValue(time: string) {
  return time.length >= 8 ? time.slice(0, 8) : `${time.slice(0, 5)}:00`;
}

type ReservationSlotPickerProps = {
  branchId: number;
  date: string;
  partySize?: number;
  selectedTime: string;
  onSelectTime: (time: string) => void;
  /** Keep current booking time visible when rescheduling outside configured slots. */
  includeTime?: string;
  /**
   * Staff/owner manual booking: use authenticated lead=0 slots API and skip the
   * customer FE 30-minute filter. Requires restaurantId.
   */
  staffMode?: boolean;
  restaurantId?: number;
};

export default function ReservationSlotPicker({
  branchId,
  date,
  partySize,
  selectedTime,
  onSelectTime,
  includeTime,
  staffMode = false,
  restaurantId = 0,
}: ReservationSlotPickerProps) {
  const publicSlots = useBranchTimeSlots(branchId, date, partySize, !staffMode);
  const staffSlots = useStaffBranchTimeSlots(
    restaurantId,
    branchId,
    date,
    partySize,
    staffMode && restaurantId > 0,
  );

  const timeSlotsPayload = staffMode ? staffSlots.data : publicSlots.data;
  const isLoading = staffMode ? staffSlots.isLoading : publicSlots.isLoading;
  const isError = staffMode ? staffSlots.isError : publicSlots.isError;
  const refetch = staffMode ? staffSlots.refetch : publicSlots.refetch;
  const error = staffMode ? staffSlots.error : publicSlots.error;

  const slots = timeSlotsPayload?.slots ?? [];
  const onlineReservationsConfigured =
    timeSlotsPayload?.online_reservations_configured ?? true;

  const displaySlots: TimeSlot[] = (() => {
    // Staff mode: backend already applied min_lead_minutes=0 — do not double-filter.
    const tz = timeSlotsPayload?.timezone || DEFAULT_BUSINESS_TIMEZONE;
    const filtered = staffMode
      ? slots
      : filterBookableReservationSlots(slots, date, undefined, tz);
    if (!includeTime) return filtered;
    const normalized = normalizeTimeValue(includeTime);
    const exists = filtered.some((slot) => normalizeTimeValue(slot.start_time) === normalized);
    if (exists) return filtered;
    return [
      ...filtered,
      {
        id: -1,
        day_of_week: 0,
        day_name: '',
        start_time: normalized,
        end_time: normalized,
        slot_duration_minutes: 60,
        max_capacity: 1,
        is_active: true,
        remaining_capacity: 1,
        is_full: false,
      },
    ].sort((a, b) => a.start_time.localeCompare(b.start_time));
  })();

  if (!date) {
    return <p className="text-sm text-slate-500">Pick a date to see available time slots.</p>;
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading time slots…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <p>Could not load time slots.</p>
        <p className="text-xs">{(error as Error)?.message || 'Please try again.'}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (displaySlots.length === 0) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {timeSlotsPayload?.message ||
          (!onlineReservationsConfigured
            ? "This restaurant hasn't set up opening hours or reservation times yet."
            : 'No reservation times available on this date — try another day.')}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {displaySlots.map((slot) => {
        const slotTime = normalizeTimeValue(slot.start_time);
        const isSelected = normalizeTimeValue(selectedTime) === slotTime;
        const isCurrentBookingSlot = Boolean(
          includeTime && normalizeTimeValue(includeTime) === slotTime,
        );
        const isDisabled = Boolean(slot.is_full && !isCurrentBookingSlot);
        const capacityLabel = isCurrentBookingSlot
          ? 'Current'
          : formatSlotCapacityLabel(slot);
        return (
          <button
            key={`${slot.id}-${slot.start_time}`}
            type="button"
            disabled={isDisabled}
            onClick={() => onSelectTime(slotTime)}
            className={cn(
              'rounded-lg border-2 px-2 py-2.5 text-xs font-semibold transition',
              isDisabled
                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                : isSelected
                  ? 'border-[#f05a28] bg-[#fff7f4] text-[#f05a28] shadow-sm'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-[#f8ddd3] hover:bg-[#fffaf8]',
            )}
          >
            {formatTimeLabel(slot.start_time)}
            {capacityLabel ? (
              <span className="mt-0.5 block text-[10px] font-normal leading-tight opacity-70">
                {capacityLabel}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
