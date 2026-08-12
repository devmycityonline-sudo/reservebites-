import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  AvailableTablesResponse,
  BookingLoadResponse,
  BookingLoadWeekResponse,
  CreateReservationPayload,
  PaginatedReservations,
  Reservation,
  ReservationSummary,
  ReservationTable,
  TimeSlot,
  BranchTimeSlotsResponse,
  BranchReservationSetupResponse,
} from '@/types/reservation';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

function normalizeAvailableTables(
  data: AvailableTablesResponse | ReservationTable[],
): AvailableTablesResponse {
  if (Array.isArray(data)) {
    return { floors: [], tables: data };
  }
  return {
    floors: data.floors ?? [],
    tables: data.tables ?? [],
  };
}

export const getAvailableTables = (
  branchId: number,
  date: string,
  partySize: number,
  time?: string,
  options?: { excludeId?: number; includeUnavailable?: boolean },
) =>
  api
    .get<ApiEnvelope<AvailableTablesResponse | ReservationTable[]>>(
      `/api/reservations/branches/${branchId}/available-tables/`,
      {
        params: {
          date,
          party_size: partySize,
          ...(time ? { time } : {}),
          ...(options?.excludeId != null ? { exclude_id: options.excludeId } : {}),
          ...(options?.includeUnavailable ? { include_unavailable: 1 } : {}),
        },
      },
    )
    .then((response) => normalizeAvailableTables(unwrap(response)));

export const getBranchTimeSlots = (branchId: number, date: string, partySize?: number) =>
  api
    .get<ApiEnvelope<BranchTimeSlotsResponse | TimeSlot[]>>(
      `/api/reservations/branches/${branchId}/time-slots/`,
      {
        params: {
          date,
          ...(partySize != null && partySize > 0 ? { party_size: partySize } : {}),
        },
      },
    )
    .then((response) => {
      const data = unwrap(response);
      if (Array.isArray(data)) {
        return {
          slots: data,
          online_reservations_configured: true,
          timezone: null,
          message: null,
        } satisfies BranchTimeSlotsResponse;
      }
      return {
        slots: data.slots ?? [],
        online_reservations_configured: Boolean(data.online_reservations_configured),
        timezone: data.timezone ?? null,
        message: data.message ?? null,
      } satisfies BranchTimeSlotsResponse;
    });

/** Staff/owner manual booking — same slots as public, but min_lead_minutes=0. */
export const getStaffBranchTimeSlots = (
  restaurantId: number,
  branchId: number,
  date: string,
  partySize?: number,
) =>
  api
    .get<ApiEnvelope<BranchTimeSlotsResponse | TimeSlot[]>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/time-slots/`,
      {
        params: {
          date,
          ...(partySize != null && partySize > 0 ? { party_size: partySize } : {}),
        },
      },
    )
    .then((response) => {
      const data = unwrap(response);
      if (Array.isArray(data)) {
        return {
          slots: data,
          online_reservations_configured: true,
          timezone: null,
          message: null,
        } satisfies BranchTimeSlotsResponse;
      }
      return {
        slots: data.slots ?? [],
        online_reservations_configured: Boolean(data.online_reservations_configured),
        timezone: data.timezone ?? null,
        message: data.message ?? null,
      } satisfies BranchTimeSlotsResponse;
    });

export const getBranchReservationSetup = (branchId: number) =>
  api
    .get<ApiEnvelope<BranchReservationSetupResponse>>(
      `/api/reservations/branches/${branchId}/reservation-setup/`,
    )
    .then(unwrap);

export const createReservation = (payload: CreateReservationPayload) =>
  api.post<ApiEnvelope<Reservation>>('/api/reservations/create/', payload).then(unwrap);

export const getMyReservations = (params?: {
  status?: string;
  status_group?: 'active' | 'past';
  page?: number;
  page_size?: number;
}) =>
  api
    .get<ApiEnvelope<PaginatedReservations>>('/api/reservations/my/', { params: params ?? {} })
    .then(unwrap);

export const getReservationDetail = (id: number) =>
  api.get<ApiEnvelope<Reservation>>(`/api/reservations/${id}/`).then(unwrap);

export const cancelReservation = (id: number) =>
  api.post<ApiEnvelope<unknown>>(`/api/reservations/${id}/cancel/`).then(unwrap);

export const createStaffReservation = (
  restaurantId: number,
  branchId: number,
  payload: CreateReservationPayload,
) =>
  api
    .post<ApiEnvelope<Reservation>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/`,
      { ...payload, branch: branchId },
    )
    .then(unwrap);

export const getBranchReservationSummary = (restaurantId: number, branchId: number) =>
  api
    .get<ApiEnvelope<ReservationSummary>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/summary/`,
    )
    .then(unwrap);

export const getBranchBookingLoad = (restaurantId: number, branchId: number, date: string) =>
  api
    .get<ApiEnvelope<BookingLoadResponse>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/booking-load/`,
      { params: { date } },
    )
    .then(unwrap);

export const getBranchBookingLoadRange = (
  restaurantId: number,
  branchId: number,
  fromDate: string,
  toDate: string,
) =>
  api
    .get<ApiEnvelope<BookingLoadWeekResponse>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/booking-load/`,
      { params: { from_date: fromDate, to_date: toDate } },
    )
    .then(unwrap);

export const updateAdminReservation = (
  id: number,
  payload: {
    status: string;
    table?: number;
    internal_notes?: string;
    rejection_reason?: string;
  },
) =>
  api.patch<ApiEnvelope<Reservation>>(`/api/admin/reservations/${id}/`, payload).then(unwrap);

export const getBranchReservations = (
  restaurantId: number,
  branchId: number,
  filters: {
    status?: string;
    date?: string;
    from_date?: string;
    to_date?: string;
    page?: number;
  } = {},
) =>
  api
    .get<ApiEnvelope<PaginatedReservations>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/`,
      { params: filters },
    )
    .then(unwrap);

export type UpdateBranchReservationPayload = {
  status?: string;
  table?: number | null;
  internal_notes?: string;
  rejection_reason?: string;
  guest_name?: string;
  guest_phone?: string;
  guest_email?: string;
  party_size?: number;
  reservation_date?: string;
  reservation_time?: string;
  special_requests?: string;
};

export const updateBranchReservation = (
  restaurantId: number,
  branchId: number,
  id: number,
  payload: UpdateBranchReservationPayload,
) =>
  api
    .patch<ApiEnvelope<Reservation>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/reservations/${id}/`,
      payload,
    )
    .then(unwrap);

export const getBranchTimeSlotsList = (restaurantId: number, branchId: number) =>
  api
    .get<ApiEnvelope<TimeSlot[]>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/time-slots/`,
    )
    .then(unwrap);

export const createTimeSlot = (
  restaurantId: number,
  branchId: number,
  payload: Partial<TimeSlot>,
) =>
  api
    .post<ApiEnvelope<TimeSlot>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/time-slots/`,
      payload,
    )
    .then(unwrap);

export const updateTimeSlot = (
  restaurantId: number,
  branchId: number,
  slotId: number,
  payload: Partial<TimeSlot>,
) =>
  api
    .patch<ApiEnvelope<TimeSlot>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/time-slots/${slotId}/`,
      payload,
    )
    .then(unwrap);

export const deleteTimeSlot = (restaurantId: number, branchId: number, slotId: number) =>
  api
    .delete<ApiEnvelope<unknown>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/time-slots/${slotId}/`,
    )
    .then(unwrap);

export type SeedTimeSlotsResult = {
  created: number;
  slots: TimeSlot[];
};

export const seedTimeSlotsFromHours = (restaurantId: number, branchId: number) =>
  api
    .post<ApiEnvelope<SeedTimeSlotsResult>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/time-slots/seed-from-hours/`,
    )
    .then((response) => {
      const data = unwrap(response);
      return {
        created: data.created,
        slots: data.slots ?? [],
        message: response.data.message || '',
      };
    });

export const getAdminReservations = (
  filters: {
    status?: string;
    date?: string;
    from_date?: string;
    to_date?: string;
    search?: string;
    page?: number;
  } = {},
) =>
  api.get<ApiEnvelope<PaginatedReservations>>('/api/admin/reservations/', { params: filters }).then(unwrap);

export type AdminReservationExportFilters = {
  status?: string;
  date?: string;
  from_date?: string;
  to_date?: string;
  search?: string;
};

export const downloadAdminReservationsCsv = async (filters: AdminReservationExportFilters = {}) => {
  const response = await api.get('/api/admin/reservations/', {
    params: {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.date ? { date: filters.date } : {}),
      ...(filters.from_date ? { from_date: filters.from_date } : {}),
      ...(filters.to_date ? { to_date: filters.to_date } : {}),
      ...(filters.search ? { search: filters.search } : {}),
      export: 'csv',
    },
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `admin-reservations-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
