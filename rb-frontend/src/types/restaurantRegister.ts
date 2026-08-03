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
};

export type DayFlexibleHours = {
  is_open: boolean;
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
        slots: [{ id: newSlotId(), open: '10:00', close: '22:00' }],
      },
    }),
    {} as FlexibleOperatingHours,
  );

export function dayHasOpenFlexibleSlot(day: DayFlexibleHours): boolean {
  return day.is_open && day.slots.length > 0;
}

/** HH:MM comparison — works for 24h strings from <input type="time">. */
export function flexibleSlotsOverlap(
  a: Pick<FlexibleTimeSlot, 'open' | 'close'>,
  b: Pick<FlexibleTimeSlot, 'open' | 'close'>,
): boolean {
  return a.open < b.close && a.close > b.open;
}

export function isExactFlexibleSlotDuplicate(
  a: Pick<FlexibleTimeSlot, 'open' | 'close'>,
  b: Pick<FlexibleTimeSlot, 'open' | 'close'>,
): boolean {
  return a.open === b.open && a.close === b.close;
}

export type FlexibleSlotConflict =
  | { type: 'order'; message: string; slotId?: string }
  | { type: 'duplicate'; message: string }
  | { type: 'overlap'; message: string };

/** Returns the first conflict in a day's slots, or null if valid. */
export function findDayFlexibleSlotConflict(day: DayFlexibleHours): FlexibleSlotConflict | null {
  if (!day.is_open) return null;

  for (const slot of day.slots) {
    if (!slot.open || !slot.close || slot.close <= slot.open) {
      return {
        type: 'order',
        message: 'Closing time must be after opening time',
        slotId: slot.id,
      };
    }
  }

  for (let i = 0; i < day.slots.length; i += 1) {
    for (let j = i + 1; j < day.slots.length; j += 1) {
      const a = day.slots[i];
      const b = day.slots[j];
      if (isExactFlexibleSlotDuplicate(a, b)) {
        return {
          type: 'duplicate',
          message: 'Duplicate time slots are not allowed on the same day',
        };
      }
      if (flexibleSlotsOverlap(a, b)) {
        return {
          type: 'overlap',
          message: 'Time slots on the same day cannot overlap',
        };
      }
    }
  }

  return null;
}

export function validateFlexibleOperatingHours(
  hours: FlexibleOperatingHours,
  label = 'schedule',
): string | null {
  for (const day of DAYS) {
    const conflict = findDayFlexibleSlotConflict(hours[day.key]);
    if (conflict) {
      return `${day.label}: ${conflict.message}`;
    }
  }
  return null;
}

/** Whether `candidate` can be added alongside existing slots (excludes itself by id if present). */
export function canAddFlexibleSlot(
  existing: FlexibleTimeSlot[],
  candidate: Pick<FlexibleTimeSlot, 'open' | 'close'>,
): FlexibleSlotConflict | null {
  if (!candidate.open || !candidate.close || candidate.close <= candidate.open) {
    return { type: 'order', message: 'Closing time must be after opening time' };
  }
  for (const slot of existing) {
    if (isExactFlexibleSlotDuplicate(slot, candidate)) {
      return { type: 'duplicate', message: 'This slot overlaps with an existing slot' };
    }
    if (flexibleSlotsOverlap(slot, candidate)) {
      return { type: 'overlap', message: 'This slot overlaps with an existing slot' };
    }
  }
  return null;
}

export function isFlexibleOperatingHours(value: unknown): value is FlexibleOperatingHours {
  if (!value || typeof value !== 'object') return false;
  const mon = (value as FlexibleOperatingHours).mon;
  return Boolean(mon && Array.isArray(mon.slots));
}

function isBackendFlexibleOperatingHours(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  return Object.values(raw as Record<string, unknown>).some(
    (day) => day && typeof day === 'object' && Array.isArray((day as { slots?: unknown }).slots),
  );
}

function fromBackendFlexibleOperatingHours(raw: Record<string, unknown>): FlexibleOperatingHours {
  const result = defaultFlexibleOperatingHours();
  for (const [key, dayData] of Object.entries(raw)) {
    const dayKey = DAY_KEY_ALIASES[key.toLowerCase()];
    if (!dayKey || !dayData || typeof dayData !== 'object') continue;
    const day = dayData as { is_open?: boolean; slots?: Array<{ id?: string; open?: string; close?: string }> };
    if (!Array.isArray(day.slots)) continue;
    result[dayKey] = {
      is_open: Boolean(day.is_open ?? day.slots.length > 0),
      slots: day.slots.map((slot) => ({
        id: slot.id || newSlotId(),
        open: String(slot.open || '10:00'),
        close: String(slot.close || '22:00'),
      })),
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
        slots: d.is_open
          ? [{ id: newSlotId(), open: d.open, close: d.close }]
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
        slots: openSlots.map((slot) => ({
          id: newSlotId(),
          open: slot.open,
          close: slot.close,
        })),
      },
    };
  }, {} as FlexibleOperatingHours);
}

export function collapseFlexibleToLegacyHours(hours: FlexibleOperatingHours): OperatingHours {
  return DAYS.reduce((acc, day) => {
    const dayData = hours[day.key];
    if (!dayData.is_open || !dayData.slots.length) {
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
  if (isFlexibleOperatingHours(raw)) return raw;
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
  slots: { open: string; close: string }[];
};

export const toBackendFlexibleOperatingHours = (
  hours: FlexibleOperatingHours,
): Record<string, BackendFlexibleDayHours> =>
  DAYS.reduce(
    (acc, day) => ({
      ...acc,
      [BACKEND_DAY_KEYS[day.key]]: {
        is_open: hours[day.key].is_open,
        slots: hours[day.key].slots.map(({ open, close }) => ({ open, close })),
      },
    }),
    {} as Record<string, BackendFlexibleDayHours>,
  );

export function formatFlexibleHoursSummary(
  raw?: FlexibleOperatingHours | SlotOperatingHours | OperatingHours | Record<string, unknown> | null,
): string {
  const hours = normalizeFlexibleOperatingHours(raw);
  const openDays = DAYS.filter((day) => dayHasOpenFlexibleSlot(hours[day.key]));
  if (!openDays.length) return 'Closed all week';
  const sample = hours[openDays[0].key];
  const slotText = sample.slots.map((slot) => `${slot.open}–${slot.close}`).join(', ');
  const suffix = openDays.length === 7 ? 'Daily' : `${openDays.length} days/week`;
  return `${suffix} · ${slotText}${sample.slots.length > 1 ? ' (+more slots)' : ''}`;
}
