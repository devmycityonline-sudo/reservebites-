export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type TimeSlotKey = 'morning' | 'evening' | 'night';

export type SlotPeriod = {
  is_open: boolean;
  open: string;
  close: string;
};

export type OperatingHoursDay = {
  is_open: boolean;
  open: string;
  close: string;
};

export type OperatingHours = Record<DayKey, OperatingHoursDay>;

export type DaySlotHours = {
  is_open: boolean;
  slots: Record<TimeSlotKey, SlotPeriod>;
};

export type SlotOperatingHours = Record<DayKey, DaySlotHours>;

export const TIME_SLOT_LABELS: Record<TimeSlotKey, string> = {
  morning: 'Morning',
  evening: 'Evening',
  night: 'Night',
};

export const TIME_SLOTS: TimeSlotKey[] = ['morning', 'evening', 'night'];

export type BranchFormData = {
  name: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  google_maps_link?: string;
  same_as_restaurant_hours: boolean;
  operating_hours: OperatingHours;
};

export type Step1Data = {
  email: string;
  full_name: string;
  phone: string;
  otpVerified: boolean;
};

export type Step2Data = {
  name: string;
  cuisine_types: string[];
  description: string;
  avg_cost_for_two?: number;
  price_range: 'budget' | 'mid' | 'premium' | '';
  service_types: string[];
  seating_capacity?: number;
  seating_type: 'indoor' | 'outdoor' | 'both' | '';
  delivery_radius_km?: number;
  delivery_type: 'own' | 'platform' | '';
  operating_hours: OperatingHours;
  fssai_number: string;
  fssai_document: File | null;
  gst_number: string;
  pan_number: string;
  pan_document: File | null;
  bank_account_number: string;
  ifsc_code: string;
  account_holder_name: string;
};

export type OwnerVerifyResponse = {
  access: string;
  refresh: string;
  user_id: number;
  is_new_user: boolean;
  needs_registration?: boolean;
  approval_status?: 'pending' | 'approved' | 'rejected';
  rejection_reason?: string;
  user: import('@/types/auth').AuthUser;
};

export type PendingRestaurant = {
  id: number;
  name: string;
  owner_name: string;
  owner_email: string;
  submitted_at: string;
  fssai_number: string;
  phone: string;
  cover_image_url: string;
  city?: string;
  state?: string;
  assigned_area_admin?: { id: number; email: string; full_name: string } | null;
};

export const CUISINE_OPTIONS = [
  'Indian',
  'Chinese',
  'Italian',
  'Continental',
  'Fast Food',
  'Cafe',
  'Bakery',
  'Biryani',
  'South Indian',
  'Street Food',
  'Other',
] as const;

export const SERVICE_TYPE_OPTIONS = [
  { value: 'dine_in', label: 'Dine In' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'drive_through', label: 'Drive Through' },
  { value: 'delivery', label: 'Delivery' },
] as const;

export const DAYS: { key: DayKey; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

export const FULL_DAY_LABELS: Record<DayKey, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export const defaultOperatingHours = (): OperatingHours =>
  DAYS.reduce(
    (acc, day) => ({
      ...acc,
      [day.key]: { is_open: true, open: '10:00', close: '22:00' },
    }),
    {} as OperatingHours,
  );

const defaultSlotPeriod = (open: string, close: string, isOpen = true): SlotPeriod => ({
  is_open: isOpen,
  open,
  close,
});

export const defaultSlotOperatingHours = (): SlotOperatingHours =>
  DAYS.reduce(
    (acc, day) => ({
      ...acc,
      [day.key]: {
        is_open: true,
        slots: {
          morning: defaultSlotPeriod('08:00', '12:00'),
          evening: defaultSlotPeriod('12:00', '17:00'),
          night: defaultSlotPeriod('17:00', '23:00'),
        },
      },
    }),
    {} as SlotOperatingHours,
  );

export function dayHasOpenSlot(day: DaySlotHours): boolean {
  if (!day.is_open) return false;
  return Object.values(day.slots).some((slot) => slot.is_open);
}

export function isSlotOperatingHours(value: unknown): value is SlotOperatingHours {
  if (!value || typeof value !== 'object') return false;
  const mon = (value as SlotOperatingHours).mon;
  return Boolean(mon?.slots?.morning);
}

export function legacyHoursToSlotHours(legacy: OperatingHours): SlotOperatingHours {
  return DAYS.reduce((acc, day) => {
    const d = legacy[day.key] ?? { is_open: true, open: '10:00', close: '22:00' };
    const base = { is_open: d.is_open, open: d.open, close: d.close };
    return {
      ...acc,
      [day.key]: {
        is_open: d.is_open,
        slots: {
          morning: { ...base },
          evening: { is_open: false, open: '12:00', close: '17:00' },
          night: { is_open: false, open: '17:00', close: '23:00' },
        },
      },
    };
  }, {} as SlotOperatingHours);
}

export type FlexibleTimeSlot = {
  id: string;
  open: string;
  close: string;
  /** When true, `close` is on the next calendar day (explicit overnight; never inferred). */
  closesNextDay?: boolean;
};

export type DayFlexibleHours = {
  is_open: boolean;
  /** Explicit 24-hour open day — no slot open/close times to validate. */
  isOpen24Hours?: boolean;
  slots: FlexibleTimeSlot[];
};

export type FlexibleOperatingHours = Record<DayKey, DayFlexibleHours>;

export const MAX_CUISINE_SELECTIONS = 7;

export const IMAGE_UPLOAD_HINT = 'jpeg, png or jpg · max 5MB each · up to 15';

const newSlotId = () => `slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const defaultFlexibleOperatingHours = (): FlexibleOperatingHours =>
  DAYS.reduce(
    (acc, day) => ({
      ...acc,
      [day.key]: {
        is_open: true,
        isOpen24Hours: false,
        slots: [{ id: newSlotId(), open: '10:00', close: '22:00', closesNextDay: false }],
      },
    }),
    {} as FlexibleOperatingHours,
  );

export function dayHasOpenFlexibleSlot(day: DayFlexibleHours): boolean {
  return day.is_open && (Boolean(day.isOpen24Hours) || day.slots.length > 0);
}

/** Minimum allowed duration for a single slot (minutes), including overnight. */
export const MIN_FLEXIBLE_SLOT_DURATION_MINUTES = 15;

export const MINUTES_PER_DAY = 24 * 60;
export const WEEK_MINUTES = 7 * MINUTES_PER_DAY;

const FLEXIBLE_SLOT_DAY_END_MINUTES = 23 * 60 + 59; // 23:59
const FLEXIBLE_SLOT_SUGGEST_DURATION_MINUTES = 60;

export function hhmmToMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map((part) => Number(part) || 0);
  return h * 60 + m;
}

function minutesToHhmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(FLEXIBLE_SLOT_DAY_END_MINUTES, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type WeekInterval = { start: number; end: number };

/** Absolute [start, end) minutes from week start (Mon 00:00). Overnight may end past next day. */
export function slotToWeekInterval(
  dayIndex: number,
  slot: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
): WeekInterval | null {
  const open = (slot.open || '').trim();
  const close = (slot.close || '').trim();
  if (!open || !close) return null;
  const openMin = hhmmToMinutes(open);
  const closeMin = hhmmToMinutes(close);
  const start = dayIndex * MINUTES_PER_DAY + openMin;
  const end = slot.closesNextDay
    ? dayIndex * MINUTES_PER_DAY + MINUTES_PER_DAY + closeMin
    : dayIndex * MINUTES_PER_DAY + closeMin;
  if (end <= start) return null;
  return { start, end };
}

export function weekIntervalsOverlap(a: WeekInterval, b: WeekInterval): boolean {
  const overlaps = (as: number, ae: number, bs: number, be: number) => as < be && ae > bs;
  return (
    overlaps(a.start, a.end, b.start, b.end) ||
    overlaps(a.start, a.end, b.start + WEEK_MINUTES, b.end + WEEK_MINUTES) ||
    overlaps(a.start + WEEK_MINUTES, a.end + WEEK_MINUTES, b.start, b.end)
  );
}

export function slotDurationMinutes(
  slot: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
): number | null {
  const open = (slot.open || '').trim();
  const close = (slot.close || '').trim();
  if (!open || !close) return null;
  const openMin = hhmmToMinutes(open);
  const closeMin = hhmmToMinutes(close);
  if (slot.closesNextDay) {
    return MINUTES_PER_DAY - openMin + closeMin;
  }
  return closeMin - openMin;
}

/** Overlap using absolute intervals (supports overnight via closesNextDay). */
export function flexibleSlotsOverlap(
  a: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
  b: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
  dayIndexA = 0,
  dayIndexB = 0,
): boolean {
  const ia = slotToWeekInterval(dayIndexA, a);
  const ib = slotToWeekInterval(dayIndexB, b);
  if (!ia || !ib) return false;
  return weekIntervalsOverlap(ia, ib);
}

export function isExactFlexibleSlotDuplicate(
  a: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
  b: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
): boolean {
  return (
    a.open === b.open &&
    a.close === b.close &&
    Boolean(a.closesNextDay) === Boolean(b.closesNextDay)
  );
}

export type FlexibleSlotConflict =
  | { type: 'empty'; message: string; slotId?: string }
  | { type: 'order'; message: string; slotId?: string }
  | { type: 'duration'; message: string; slotId?: string }
  | { type: 'duplicate'; message: string; slotId?: string }
  | { type: 'overlap'; message: string; slotId?: string };

const MSG_EMPTY = 'Opening and closing times are required';
const MSG_ORDER =
  'Closing time must be later the same day — enable “Closes after midnight” for overnight hours';
const MSG_ORDER_OVERNIGHT =
  'Overnight slots need a closing time on the next day (use “Open 24 hours” for a full day)';
const MSG_DURATION = `Each slot must be at least ${MIN_FLEXIBLE_SLOT_DURATION_MINUTES} minutes`;
const MSG_DURATION_MAX =
  'Overnight slots must be shorter than 24 hours — use “Open 24 hours” for a full day';
const MSG_DUPLICATE = 'Duplicate time slots are not allowed on the same day';
const MSG_OVERLAP = 'Time slots cannot overlap';

/**
 * Validate a single slot's open/close (same-day or explicit overnight).
 * Empty open/close are invalid for active non-24h days.
 */
export function validateFlexibleSlotTimes(
  slot: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'> & { id?: string },
): FlexibleSlotConflict | null {
  const open = (slot.open || '').trim();
  const close = (slot.close || '').trim();
  if (!open || !close) {
    return { type: 'empty', message: MSG_EMPTY, slotId: slot.id };
  }
  if (!slot.closesNextDay) {
    if (close <= open) {
      return { type: 'order', message: MSG_ORDER, slotId: slot.id };
    }
  }
  const duration = slotDurationMinutes(slot);
  if (duration === null) {
    return { type: 'empty', message: MSG_EMPTY, slotId: slot.id };
  }
  if (duration < MIN_FLEXIBLE_SLOT_DURATION_MINUTES) {
    return { type: 'duration', message: MSG_DURATION, slotId: slot.id };
  }
  if (slot.closesNextDay && duration >= MINUTES_PER_DAY) {
    return { type: 'duration', message: MSG_DURATION_MAX, slotId: slot.id };
  }
  if (slot.closesNextDay && duration <= 0) {
    return { type: 'order', message: MSG_ORDER_OVERNIGHT, slotId: slot.id };
  }
  return null;
}

/** Per-slot error map for an open day (empty when day is closed or 24 hours). */
export function getDayFlexibleSlotErrors(day: DayFlexibleHours): Record<string, string> {
  const out: Record<string, string> = {};
  if (!day.is_open || day.isOpen24Hours) return out;

  for (const slot of day.slots) {
    const err = validateFlexibleSlotTimes(slot);
    if (err) out[slot.id] = err.message;
  }

  for (let i = 0; i < day.slots.length; i += 1) {
    for (let j = i + 1; j < day.slots.length; j += 1) {
      const a = day.slots[i];
      const b = day.slots[j];
      if (validateFlexibleSlotTimes(a) || validateFlexibleSlotTimes(b)) continue;

      if (isExactFlexibleSlotDuplicate(a, b)) {
        if (!out[a.id]) out[a.id] = MSG_DUPLICATE;
        if (!out[b.id]) out[b.id] = MSG_DUPLICATE;
      } else if (flexibleSlotsOverlap(a, b, 0, 0)) {
        if (!out[a.id]) out[a.id] = MSG_OVERLAP;
        if (!out[b.id]) out[b.id] = MSG_OVERLAP;
      }
    }
  }

  return out;
}

/** Returns the first conflict in a day's slots, or null if valid. Closed / 24h days are skipped. */
export function findDayFlexibleSlotConflict(day: DayFlexibleHours): FlexibleSlotConflict | null {
  if (!day.is_open) return null;
  if (day.isOpen24Hours) return null;

  if (day.slots.length === 0) {
    return {
      type: 'empty',
      message: 'Open days need at least one time slot',
    };
  }

  const errors = getDayFlexibleSlotErrors(day);
  const firstId = Object.keys(errors)[0];
  if (!firstId) return null;
  const message = errors[firstId];
  let type: FlexibleSlotConflict['type'] = 'order';
  if (message === MSG_EMPTY) type = 'empty';
  else if (message === MSG_DURATION || message === MSG_DURATION_MAX) type = 'duration';
  else if (message === MSG_DUPLICATE) type = 'duplicate';
  else if (message === MSG_OVERLAP) type = 'overlap';
  else if (message === MSG_ORDER || message === MSG_ORDER_OVERNIGHT) type = 'order';
  return { type, message, slotId: firstId };
}

type WeekSlotInterval = WeekInterval & {
  dayKey: DayKey;
  dayLabel: string;
  slotId: string;
  label: string;
  open: string;
  close: string;
  closesNextDay: boolean;
  is24Hours: boolean;
};

function collectWeekIntervals(hours: FlexibleOperatingHours): WeekSlotInterval[] {
  const intervals: WeekSlotInterval[] = [];
  DAYS.forEach((day, dayIndex) => {
    const dayData = hours[day.key];
    if (!dayData?.is_open) return;
    const fullLabel = FULL_DAY_LABELS[day.key];
    if (dayData.isOpen24Hours) {
      intervals.push({
        dayKey: day.key,
        dayLabel: fullLabel,
        slotId: `${day.key}-24h`,
        label: `${fullLabel} (24 hours)`,
        open: '00:00',
        close: '24:00',
        closesNextDay: false,
        is24Hours: true,
        start: dayIndex * MINUTES_PER_DAY,
        end: (dayIndex + 1) * MINUTES_PER_DAY,
      });
      return;
    }
    for (const slot of dayData.slots) {
      if (validateFlexibleSlotTimes(slot)) continue;
      const interval = slotToWeekInterval(dayIndex, slot);
      if (!interval) continue;
      intervals.push({
        dayKey: day.key,
        dayLabel: fullLabel,
        slotId: slot.id,
        label: `${fullLabel} ${slot.open}–${slot.close}${slot.closesNextDay ? ' (+1 day)' : ''}`,
        open: slot.open,
        close: slot.close,
        closesNextDay: Boolean(slot.closesNextDay),
        is24Hours: false,
        ...interval,
      });
    }
  });
  return intervals;
}

function weekOverlapMessage(self: WeekSlotInterval, other: WeekSlotInterval): string {
  if (other.is24Hours) {
    return `This overlaps with ${other.dayLabel}'s 24-hour schedule`;
  }
  if (self.closesNextDay && !other.closesNextDay) {
    return `This overlaps with ${other.dayLabel}'s ${other.open}–${other.close} slot`;
  }
  if (other.closesNextDay && !self.closesNextDay) {
    return `This overlaps with ${other.dayLabel}'s overnight slot (ends ${other.close})`;
  }
  if (other.closesNextDay) {
    return `This overlaps with ${other.dayLabel}'s overnight slot (${other.open}–${other.close})`;
  }
  return `This overlaps with ${other.dayLabel}'s ${other.open}–${other.close} slot`;
}

/**
 * Cross-day overnight / week spillover errors keyed by slot id (and `${day}-24h` for 24h days).
 * Same-day overlaps are left to getDayFlexibleSlotErrors.
 */
export function getWeekFlexibleSlotErrors(hours: FlexibleOperatingHours): Record<string, string> {
  const out: Record<string, string> = {};
  const intervals = collectWeekIntervals(hours);
  for (let i = 0; i < intervals.length; i += 1) {
    for (let j = i + 1; j < intervals.length; j += 1) {
      const a = intervals[i];
      const b = intervals[j];
      if (a.dayKey === b.dayKey) continue;
      if (!weekIntervalsOverlap(a, b)) continue;
      if (!out[a.slotId]) out[a.slotId] = weekOverlapMessage(a, b);
      if (!out[b.slotId]) out[b.slotId] = weekOverlapMessage(b, a);
    }
  }
  return out;
}

/** Day-level week errors for 24-hour days (no real slot ids). */
export function getWeekFlexibleDayErrors(hours: FlexibleOperatingHours): Partial<Record<DayKey, string>> {
  const slotErrors = getWeekFlexibleSlotErrors(hours);
  const out: Partial<Record<DayKey, string>> = {};
  for (const day of DAYS) {
    const key = `${day.key}-24h`;
    if (slotErrors[key]) out[day.key] = slotErrors[key];
  }
  return out;
}

/** Cross-day / overnight spillover conflicts across the week (incl. Sun→Mon wrap). */
export function findWeekFlexibleSlotConflict(hours: FlexibleOperatingHours): string | null {
  const errors = getWeekFlexibleSlotErrors(hours);
  const first = Object.values(errors)[0];
  return first ?? null;
}

/** All inline slot errors for the grid (same-day + cross-day week spillover). */
export function getAllFlexibleSlotErrors(hours: FlexibleOperatingHours): Record<string, string> {
  const out: Record<string, string> = {};
  for (const day of DAYS) {
    Object.assign(out, getDayFlexibleSlotErrors(hours[day.key]));
  }
  // Week/cross-day messages fill slots that don't already have a same-day error.
  const week = getWeekFlexibleSlotErrors(hours);
  for (const [slotId, message] of Object.entries(week)) {
    if (slotId.endsWith('-24h')) continue;
    if (!out[slotId]) out[slotId] = message;
  }
  return out;
}

export function validateFlexibleOperatingHours(
  hours: FlexibleOperatingHours,
  _label = 'schedule',
): string | null {
  for (const day of DAYS) {
    const conflict = findDayFlexibleSlotConflict(hours[day.key]);
    if (conflict) {
      return `${day.label}: ${conflict.message}`;
    }
  }
  return findWeekFlexibleSlotConflict(hours);
}

/** Whether `candidate` can be added alongside existing slots (same-day; never auto-overnight). */
export function canAddFlexibleSlot(
  existing: FlexibleTimeSlot[],
  candidate: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
  options?: { occupiedFromPreviousDayUntilMinutes?: number },
): FlexibleSlotConflict | null {
  const normalized = { ...candidate, closesNextDay: Boolean(candidate.closesNextDay) };
  const single = validateFlexibleSlotTimes(normalized);
  if (single) return single;

  const spillEnd = options?.occupiedFromPreviousDayUntilMinutes ?? 0;
  if (!normalized.closesNextDay && hhmmToMinutes(normalized.open) < spillEnd) {
    return {
      type: 'overlap',
      message: 'This slot overlaps overnight hours from the previous day',
    };
  }

  for (const slot of existing) {
    if (isExactFlexibleSlotDuplicate(slot, normalized)) {
      return { type: 'duplicate', message: MSG_DUPLICATE };
    }
    if (flexibleSlotsOverlap(slot, normalized, 0, 0)) {
      return { type: 'overlap', message: MSG_OVERLAP };
    }
  }
  return null;
}

/**
 * Propose a non-overlapping same-day HH:MM window for a new slot.
 * Never suggests overnight (closesNextDay) — user must opt in via the checkbox.
 */
export function suggestNextFlexibleSlot(
  existing: FlexibleTimeSlot[],
  options?: { occupiedFromPreviousDayUntilMinutes?: number },
): Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'> | null {
  const spillEnd = Math.max(0, options?.occupiedFromPreviousDayUntilMinutes ?? 0);
  const occupiedFloor = spillEnd;

  if (existing.length === 0) {
    const openMin = Math.max(occupiedFloor, hhmmToMinutes('10:00'));
    const closeMin = Math.min(FLEXIBLE_SLOT_DAY_END_MINUTES, openMin + FLEXIBLE_SLOT_SUGGEST_DURATION_MINUTES);
    if (closeMin - openMin < MIN_FLEXIBLE_SLOT_DURATION_MINUTES) return null;
    const candidate = {
      open: minutesToHhmm(openMin),
      close: minutesToHhmm(Math.max(closeMin, openMin + 60 <= FLEXIBLE_SLOT_DAY_END_MINUTES ? openMin + 60 : closeMin)),
      closesNextDay: false as const,
    };
    // Prefer classic default when free
    if (occupiedFloor === 0) return { open: '10:00', close: '22:00', closesNextDay: false };
    if (!canAddFlexibleSlot([], candidate, options)) return candidate;
    return null;
  }

  const sorted = [...existing].sort((a, b) => a.open.localeCompare(b.open));
  const proposals: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>[] = [];

  const pushWindow = (startMin: number, endMin: number) => {
    const start = Math.max(startMin, occupiedFloor);
    if (endMin - start < MIN_FLEXIBLE_SLOT_DURATION_MINUTES) return;
    proposals.push({
      open: minutesToHhmm(start),
      close: minutesToHhmm(endMin),
      closesNextDay: false,
    });
  };

  const last = sorted[sorted.length - 1];
  const lastClose = last.closesNextDay
    ? FLEXIBLE_SLOT_DAY_END_MINUTES + 1 // no same-day room after overnight
    : hhmmToMinutes(last.close);
  if (!last.closesNextDay && FLEXIBLE_SLOT_DAY_END_MINUTES > lastClose) {
    const duration = Math.min(
      FLEXIBLE_SLOT_SUGGEST_DURATION_MINUTES,
      FLEXIBLE_SLOT_DAY_END_MINUTES - lastClose,
    );
    pushWindow(lastClose, lastClose + duration);
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (sorted[i].closesNextDay) continue;
    const gapStart = hhmmToMinutes(sorted[i].close);
    const gapEnd = hhmmToMinutes(sorted[i + 1].open);
    if (gapEnd - gapStart < MIN_FLEXIBLE_SLOT_DURATION_MINUTES) continue;
    const duration = Math.min(FLEXIBLE_SLOT_SUGGEST_DURATION_MINUTES, gapEnd - gapStart);
    pushWindow(gapStart, gapStart + duration);
  }

  const firstOpen = hhmmToMinutes(sorted[0].open);
  if (firstOpen - occupiedFloor >= MIN_FLEXIBLE_SLOT_DURATION_MINUTES) {
    const duration = Math.min(FLEXIBLE_SLOT_SUGGEST_DURATION_MINUTES, firstOpen - occupiedFloor);
    pushWindow(firstOpen - duration, firstOpen);
  }

  for (const candidate of proposals) {
    if (!canAddFlexibleSlot(existing, candidate, options)) {
      return candidate;
    }
  }
  return null;
}

/** Minutes past midnight that a previous day's overnight spill occupies on "today". */
export function previousDayOvernightSpillEndMinutes(previousDay: DayFlexibleHours | undefined): number {
  if (!previousDay?.is_open || previousDay.isOpen24Hours) {
    return previousDay?.isOpen24Hours ? MINUTES_PER_DAY : 0;
  }
  let maxClose = 0;
  for (const slot of previousDay.slots) {
    if (!slot.closesNextDay) continue;
    if (validateFlexibleSlotTimes(slot)) continue;
    maxClose = Math.max(maxClose, hhmmToMinutes(slot.close));
  }
  return maxClose;
}

/** Sort slots chronologically by open time (stable for equal opens). */
export function sortFlexibleSlotsChronologically(slots: FlexibleTimeSlot[]): FlexibleTimeSlot[] {
  return [...slots].sort((a, b) => {
    const byOpen = (a.open || '').localeCompare(b.open || '');
    if (byOpen !== 0) return byOpen;
    return (a.close || '').localeCompare(b.close || '');
  });
}

/** True when flexible hours cannot be losslessly collapsed to legacy single open/close. */
export function hoursNeedFlexibleBackend(hours: FlexibleOperatingHours): boolean {
  return DAYS.some(({ key }) => {
    const day = hours[key];
    if (!day?.is_open) return false;
    if (day.isOpen24Hours) return true;
    return day.slots.some((slot) => Boolean(slot.closesNextDay)) || day.slots.length > 1;
  });
}

export function isFlexibleOperatingHours(value: unknown): value is FlexibleOperatingHours {
  if (!value || typeof value !== 'object') return false;
  const mon = (value as FlexibleOperatingHours).mon;
  return Boolean(mon && Array.isArray(mon.slots));
}

function isBackendFlexibleOperatingHours(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  return Object.values(raw as Record<string, unknown>).some((day) => {
    if (!day || typeof day !== 'object') return false;
    const d = day as { slots?: unknown; is_24_hours?: unknown; isOpen24Hours?: unknown };
    return Array.isArray(d.slots) || Boolean(d.is_24_hours) || Boolean(d.isOpen24Hours);
  });
}

function coerceClosesNextDay(slot: Record<string, unknown>): boolean {
  return Boolean(slot.closesNextDay ?? slot.closes_next_day);
}

function coerceIsOpen24Hours(day: Record<string, unknown>): boolean {
  return Boolean(day.isOpen24Hours ?? day.is_24_hours);
}

function normalizeFlexibleDayFlags(hours: FlexibleOperatingHours): FlexibleOperatingHours {
  return DAYS.reduce((acc, day) => {
    const d = hours[day.key] ?? { is_open: false, slots: [] };
    return {
      ...acc,
      [day.key]: {
        is_open: Boolean(d.is_open),
        isOpen24Hours: Boolean(d.isOpen24Hours),
        slots: (d.slots || []).map((slot) => ({
          id: slot.id || newSlotId(),
          open: String(slot.open || ''),
          close: String(slot.close || ''),
          closesNextDay: Boolean(slot.closesNextDay),
        })),
      },
    };
  }, {} as FlexibleOperatingHours);
}

function fromBackendFlexibleOperatingHours(raw: Record<string, unknown>): FlexibleOperatingHours {
  const result = defaultFlexibleOperatingHours();
  for (const [key, dayData] of Object.entries(raw)) {
    const dayKey = DAY_KEY_ALIASES[key.toLowerCase()];
    if (!dayKey || !dayData || typeof dayData !== 'object') continue;
    const day = dayData as Record<string, unknown>;
    const slotsRaw = day.slots;
    const is24 = coerceIsOpen24Hours(day);
    if (!Array.isArray(slotsRaw) && !is24) continue;
    const slots = Array.isArray(slotsRaw)
      ? slotsRaw.map((slot) => {
          const s = (slot && typeof slot === 'object' ? slot : {}) as Record<string, unknown>;
          return {
            id: String(s.id || newSlotId()),
            open: String(s.open || '10:00'),
            close: String(s.close || '22:00'),
            closesNextDay: coerceClosesNextDay(s),
          };
        })
      : [];
    result[dayKey] = {
      is_open: Boolean(day.is_open ?? (is24 || slots.length > 0)),
      isOpen24Hours: is24,
      slots: is24 ? [] : slots,
    };
  }
  return result;
}

export function legacyHoursToFlexible(legacy: OperatingHours): FlexibleOperatingHours {
  return DAYS.reduce((acc, day) => {
    const d = legacy[day.key] ?? { is_open: true, open: '10:00', close: '22:00' };
    return {
      ...acc,
      [day.key]: {
        is_open: d.is_open,
        isOpen24Hours: false,
        slots: d.is_open
          ? [{ id: newSlotId(), open: d.open, close: d.close, closesNextDay: false }]
          : [],
      },
    };
  }, {} as FlexibleOperatingHours);
}

export function slotHoursToFlexible(hours: SlotOperatingHours): FlexibleOperatingHours {
  return DAYS.reduce((acc, day) => {
    const d = hours[day.key];
    const openSlots = Object.values(d.slots).filter((slot) => slot.is_open);
    return {
      ...acc,
      [day.key]: {
        is_open: d.is_open && openSlots.length > 0,
        isOpen24Hours: false,
        slots: openSlots.map((slot) => ({
          id: newSlotId(),
          open: slot.open,
          close: slot.close,
          closesNextDay: false,
        })),
      },
    };
  }, {} as FlexibleOperatingHours);
}

/**
 * Collapse flexible → legacy single window.
 * Days with overnight or 24-hour flags cannot be represented losslessly and are marked closed
 * (callers that need overnight must use toBackendFlexibleOperatingHours / hoursNeedFlexibleBackend).
 */
export function collapseFlexibleToLegacyHours(hours: FlexibleOperatingHours): OperatingHours {
  return DAYS.reduce((acc, day) => {
    const dayData = hours[day.key];
    const cannotCollapse =
      Boolean(dayData.isOpen24Hours) || dayData.slots.some((slot) => Boolean(slot.closesNextDay));
    if (!dayData.is_open || !dayData.slots.length || cannotCollapse) {
      return {
        ...acc,
        [day.key]: { is_open: false, open: '10:00', close: '22:00' },
      };
    }
    const opens = dayData.slots.map((slot) => slot.open).sort();
    const closes = dayData.slots.map((slot) => slot.close).sort();
    return {
      ...acc,
      [day.key]: {
        is_open: true,
        open: opens[0],
        close: closes[closes.length - 1],
      },
    };
  }, {} as OperatingHours);
}

export function normalizeFlexibleOperatingHours(
  raw?: FlexibleOperatingHours | SlotOperatingHours | OperatingHours | Record<string, unknown> | null,
): FlexibleOperatingHours {
  if (isFlexibleOperatingHours(raw)) return normalizeFlexibleDayFlags(raw);
  if (isSlotOperatingHours(raw)) return slotHoursToFlexible(raw);
  if (raw && typeof raw === 'object' && isBackendFlexibleOperatingHours(raw)) {
    return fromBackendFlexibleOperatingHours(raw as Record<string, unknown>);
  }
  const legacy = normalizeOperatingHours(raw as OperatingHours | null);
  return legacyHoursToFlexible(legacy);
}

export function collapseSlotsToLegacyHours(hours: SlotOperatingHours | FlexibleOperatingHours): OperatingHours {
  if (isFlexibleOperatingHours(hours)) {
    return collapseFlexibleToLegacyHours(hours);
  }
  return DAYS.reduce((acc, day) => {
    const dayData = hours[day.key];
    const openSlots = Object.values(dayData.slots).filter((slot) => slot.is_open);
    if (!dayData.is_open || openSlots.length === 0) {
      return {
        ...acc,
        [day.key]: { is_open: false, open: '10:00', close: '22:00' },
      };
    }
    const opens = openSlots.map((slot) => slot.open).sort();
    const closes = openSlots.map((slot) => slot.close).sort();
    return {
      ...acc,
      [day.key]: {
        is_open: true,
        open: opens[0],
        close: closes[closes.length - 1],
      },
    };
  }, {} as OperatingHours);
}

export function normalizeSlotOperatingHours(
  raw?: SlotOperatingHours | OperatingHours | Record<string, unknown> | null,
): SlotOperatingHours {
  if (isSlotOperatingHours(raw)) return raw;
  const legacy = normalizeOperatingHours(raw as OperatingHours | null);
  return legacyHoursToSlotHours(legacy);
}

const DAY_KEY_ALIASES: Record<string, DayKey> = {
  mon: 'mon',
  monday: 'mon',
  tue: 'tue',
  tuesday: 'tue',
  wed: 'wed',
  wednesday: 'wed',
  thu: 'thu',
  thursday: 'thu',
  fri: 'fri',
  friday: 'fri',
  sat: 'sat',
  saturday: 'sat',
  sun: 'sun',
  sunday: 'sun',
};

const BACKEND_DAY_KEYS: Record<DayKey, string> = {
  mon: 'monday',
  tue: 'tuesday',
  wed: 'wednesday',
  thu: 'thursday',
  fri: 'friday',
  sat: 'saturday',
  sun: 'sunday',
};

export const normalizeOperatingHours = (
  raw?: OperatingHours | Record<string, unknown> | null,
): OperatingHours => {
  const defaults = defaultOperatingHours();
  if (!raw || typeof raw !== 'object') return defaults;

  const normalized = { ...defaults };
  for (const [key, hours] of Object.entries(raw)) {
    const dayKey = DAY_KEY_ALIASES[key.toLowerCase()];
    if (!dayKey) continue;
    if (!hours || typeof hours !== 'object') continue;
    const dayHours = hours as Partial<OperatingHoursDay>;
    normalized[dayKey] = {
      is_open: dayHours.is_open ?? defaults[dayKey].is_open,
      open: String(dayHours.open || defaults[dayKey].open),
      close: String(dayHours.close || defaults[dayKey].close),
    };
  }
  return normalized;
};

export const toBackendOperatingHours = (
  hours: OperatingHours,
): Record<string, OperatingHoursDay> =>
  DAYS.reduce(
    (acc, day) => ({
      ...acc,
      [BACKEND_DAY_KEYS[day.key]]: hours[day.key],
    }),
    {} as Record<string, OperatingHoursDay>,
  );

export type BackendFlexibleDayHours = {
  is_open: boolean;
  is_24_hours?: boolean;
  slots: { open: string; close: string; closes_next_day?: boolean }[];
};

export const toBackendFlexibleOperatingHours = (
  hours: FlexibleOperatingHours,
): Record<string, BackendFlexibleDayHours> =>
  DAYS.reduce(
    (acc, day) => {
      const dayData = hours[day.key];
      const is24 = Boolean(dayData.isOpen24Hours);
      return {
        ...acc,
        [BACKEND_DAY_KEYS[day.key]]: {
          is_open: dayData.is_open,
          is_24_hours: is24,
          slots: is24
            ? []
            : dayData.slots.map(({ open, close, closesNextDay }) => ({
                open,
                close,
                closes_next_day: Boolean(closesNextDay),
              })),
        },
      };
    },
    {} as Record<string, BackendFlexibleDayHours>,
  );

export function formatFlexibleHoursSummary(
  raw?: FlexibleOperatingHours | SlotOperatingHours | OperatingHours | Record<string, unknown> | null,
): string {
  const hours = normalizeFlexibleOperatingHours(raw);
  const openDays = DAYS.filter((day) => dayHasOpenFlexibleSlot(hours[day.key]));
  if (!openDays.length) return 'Closed all week';
  const sample = hours[openDays[0].key];
  const slotText = sample.isOpen24Hours
    ? '24 hours'
    : sample.slots
        .map((slot) =>
          slot.closesNextDay ? `${slot.open}–${slot.close} (+1 day)` : `${slot.open}–${slot.close}`,
        )
        .join(', ');
  const suffix = openDays.length === 7 ? 'Daily' : `${openDays.length} days/week`;
  return `${suffix} · ${slotText}${!sample.isOpen24Hours && sample.slots.length > 1 ? ' (+more slots)' : ''}`;
}

export function nextDayKey(dayKey: DayKey): DayKey {
  const idx = DAYS.findIndex((d) => d.key === dayKey);
  return DAYS[(idx + 1) % DAYS.length].key;
}

export function formatOvernightHelper(
  dayKey: DayKey,
  slot: Pick<FlexibleTimeSlot, 'open' | 'close' | 'closesNextDay'>,
): string | null {
  if (!slot.closesNextDay || !slot.open || !slot.close) return null;
  const day = DAYS.find((d) => d.key === dayKey);
  const next = DAYS.find((d) => d.key === nextDayKey(dayKey));
  if (!day || !next) return null;
  return `${day.label.slice(0, 3)} ${slot.open} → ${next.label.slice(0, 3)} ${slot.close}`;
}
