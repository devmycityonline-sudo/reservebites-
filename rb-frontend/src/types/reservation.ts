export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'no_show'
  | 'completed'
  | 'seated';

export interface ReservationFloor {
  id: number | null;
  name: string;
}

export interface AvailableTablesResponse {
  floors: ReservationFloor[];
  tables: ReservationTable[];
}
export interface ReservationTable {
  id: number;
  table_number: string;
  floor: string | null;
  floor_id?: number | null;
  capacity: number;
  min_capacity?: number;
  effective_capacity?: number;
  effective_min_capacity?: number;
  display_label?: string;
  is_merged_group?: boolean;
  shape: 'round' | 'square' | 'rectangle';
  status: string;
  is_active: boolean;
  position_x: number | null;
  position_y: number | null;
  /** Present when include_unavailable=1 on available-tables */
  is_available?: boolean;
  unavailable_reason?: string | null;
}

export interface TimeSlot {
  id: number;
  day_of_week: number;
  day_name: string;
  start_time: string;
  end_time: string;
  closes_next_day?: boolean;
  slot_duration_minutes: number;
  max_capacity: number;
  is_active: boolean;
  booked_count?: number;
  remaining_capacity?: number;
  is_full?: boolean;
  /** 'no_seating' = branch has no tables; 'full' = real inventory exhausted */
  unavailable_reason?: 'no_seating' | 'full' | null;
  seating_configured?: boolean;
}

export interface BranchTimeSlotsResponse {
  slots: TimeSlot[];
  online_reservations_configured: boolean;
  /** IANA timezone from branch business timezone (defaults Asia/Kolkata). */
  timezone?: string | null;
  message?: string | null;
}

export interface BranchReservationSetupResponse {
  online_reservations_configured: boolean;
  message?: string | null;
}

export interface Reservation {
  id: number;
  reservation_number: string;
  confirmation_code: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  party_size: number;
  reservation_date: string;
  reservation_time: string;
  duration_minutes: number;
  special_requests: string;
  status: ReservationStatus;
  source: string;
  rejection_reason: string;
  internal_notes: string;
  branch: number;
  branch_name: string;
  restaurant_name: string;
  table: number | null;
  table_number: string | null;
  can_cancel: boolean;
  created_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  seated_at: string | null;
}

export interface CreateReservationPayload {
  branch: number;
  table?: number;
  guest_name: string;
  guest_phone: string;
  guest_email?: string;
  party_size: number;
  reservation_date: string;
  reservation_time: string;
  duration_minutes?: number;
  special_requests?: string;
  source?: 'phone' | 'walk_in' | 'staff';
}

export interface ReservationSummary {
  pending: number;
  confirmed: number;
  today: number;
}

export interface PaginatedReservations {
  results: Reservation[];
  total: number;
  page: number;
  page_size?: number;
  total_pages: number;
}

export interface BookingLoadSlot {
  start_time: string;
  end_time?: string;
  slot_duration_minutes?: number;
  booked_count: number;
  max_capacity: number;
  remaining_capacity: number;
  is_full: boolean;
  unavailable_reason?: string | null;
  seating_configured?: boolean;
}

export interface BookingLoadDayRollup {
  booked_units: number;
  max_units: number;
  remaining_units: number;
}

export interface BookingLoadDay {
  date: string;
  slots: BookingLoadSlot[];
  day_rollup: BookingLoadDayRollup;
  message?: string | null;
}

export interface BookingLoadResponse extends BookingLoadDay {
  online_reservations_configured: boolean;
  capacity_note?: string | null;
}

export interface BookingLoadWeekResponse {
  from_date: string;
  to_date: string;
  days: BookingLoadDay[];
  online_reservations_configured: boolean;
  capacity_note?: string | null;
}
