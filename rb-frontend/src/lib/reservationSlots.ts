import type { TimeSlot } from '@/types/reservation';

/** Matches backend MIN_BOOKING_LEAD_MINUTES — India restaurant-local time. */
export const RESERVATION_LEAD_MINUTES = 30;
export const RESERVATION_TIMEZONE = 'Asia/Kolkata';

function istParts(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: RESERVATION_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '0';

  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour') === '24' ? '0' : get('hour')),
    minute: Number(get('minute')),
    second: Number(get('second')),
  };
}

/** Minutes since local midnight in Asia/Kolkata for "now", plus lead buffer. */
export function istCutoffMinutesFromMidnight(leadMinutes = RESERVATION_LEAD_MINUTES): {
  todayYmd: string;
  cutoffMinutes: number;
} {
  const now = istParts();
  const todayYmd = `${now.year}-${String(now.month).padStart(2, '0')}-${String(now.day).padStart(2, '0')}`;
  const cutoffMinutes = now.hour * 60 + now.minute + now.second / 60 + leadMinutes;
  return { todayYmd, cutoffMinutes };
}

function slotStartMinutes(startTime: string): number {
  const [h, m] = startTime.split(':').map(Number);
  return h * 60 + (m || 0);
}

/**
 * Hide past / too-soon slots for TODAY (IST). Future calendar dates are unchanged.
 * Defense-in-depth — backend is the source of truth.
 */
export function filterBookableReservationSlots(
  slots: TimeSlot[],
  dateYmd: string,
  leadMinutes = RESERVATION_LEAD_MINUTES,
): TimeSlot[] {
  if (!dateYmd || slots.length === 0) return slots;
  const { todayYmd, cutoffMinutes } = istCutoffMinutesFromMidnight(leadMinutes);
  if (dateYmd < todayYmd) return [];
  if (dateYmd > todayYmd) return slots;
  return slots.filter((slot) => slotStartMinutes(slot.start_time) > cutoffMinutes);
}

/** Slot chip subtitle: distinguish zero tables from genuinely full inventory. */
export function formatSlotCapacityLabel(slot: TimeSlot): string | null {
  if (typeof slot.remaining_capacity !== 'number') return null;
  if (slot.unavailable_reason === 'no_seating' || slot.seating_configured === false) {
    return 'Seating not configured';
  }
  if (slot.is_full || slot.remaining_capacity <= 0) return 'Full';
  if (slot.remaining_capacity <= 3) return `Only ${slot.remaining_capacity} left`;
  return `${slot.remaining_capacity} slots available`;
}

export function slotsHaveNoSeatingConfigured(slots: TimeSlot[]): boolean {
  return slots.some(
    (slot) => slot.unavailable_reason === 'no_seating' || slot.seating_configured === false,
  );
}

/** Convert "HH:MM" or "HH:MM:SS" to 12-hour label, e.g. "1:00 PM". */
export function formatReservationTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, '0')} ${period}`;
}
