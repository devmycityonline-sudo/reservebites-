export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type OperatingHoursDay = {
  is_open: boolean;
  open: string;
  close: string;
};

export type OperatingHours = Record<DayKey, OperatingHoursDay>;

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
