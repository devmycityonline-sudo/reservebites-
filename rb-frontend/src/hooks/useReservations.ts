import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import * as api from '@/services/reservationService';
import type { CreateReservationPayload } from '@/types/reservation';

export type { UpdateBranchReservationPayload } from '@/services/reservationService';

export const useMyReservations = (params?: {
  status?: string;
  status_group?: 'active' | 'past';
  page?: number;
  page_size?: number;
}) =>
  useQuery({
    queryKey: ['my-reservations', params],
    queryFn: () => api.getMyReservations(params),
  });

export const useReservationDetail = (id: number) =>
  useQuery({
    queryKey: ['reservation', id],
    queryFn: () => api.getReservationDetail(id),
    enabled: !!id,
  });

export const useAvailableTables = (
  branchId: number,
  date: string,
  partySize: number,
  time?: string,
  enabled = true,
  options?: { excludeId?: number; includeUnavailable?: boolean },
) =>
  useQuery({
    queryKey: [
      'available-tables',
      branchId,
      date,
      partySize,
      time,
      options?.excludeId ?? null,
      options?.includeUnavailable ?? false,
    ],
    queryFn: () => api.getAvailableTables(branchId, date, partySize, time, options),
    enabled: enabled && !!branchId && !!date && partySize > 0,
    retry: 1,
    staleTime: 30_000,
  });

export const useBranchTimeSlots = (
  branchId: number,
  date: string,
  partySize?: number,
  enabled = true,
) =>
  useQuery({
    queryKey: ['branch-time-slots', branchId, date, partySize],
    queryFn: () => api.getBranchTimeSlots(branchId, date, partySize),
    enabled: enabled && !!branchId && !!date,
    retry: 1,
    staleTime: 15_000,
  });

export const useStaffBranchTimeSlots = (
  restaurantId: number,
  branchId: number,
  date: string,
  partySize?: number,
  enabled = true,
) =>
  useQuery({
    queryKey: ['staff-branch-time-slots', restaurantId, branchId, date, partySize],
    queryFn: () => api.getStaffBranchTimeSlots(restaurantId, branchId, date, partySize),
    enabled: enabled && !!restaurantId && !!branchId && !!date,
    retry: 1,
    staleTime: 15_000,
  });

export const useBranchReservationSetup = (branchId: number) =>
  useQuery({
    queryKey: ['branch-reservation-setup', branchId],
    queryFn: () => api.getBranchReservationSetup(branchId),
    enabled: branchId > 0,
    retry: 1,
    staleTime: 60_000,
  });

export const useCreateReservation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReservationPayload) => api.createReservation(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-reservations'] });
      qc.invalidateQueries({ queryKey: ['branch-time-slots'] });
      qc.invalidateQueries({ queryKey: ['staff-branch-time-slots'] });
      qc.invalidateQueries({ queryKey: ['available-tables'] });
      toast.success('Reservation created successfully!');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to create reservation.');
    },
  });
};

export const useCancelReservation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.cancelReservation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-reservations'] });
      toast.success('Reservation cancelled.');
    },
    onError: () => toast.error('Could not cancel reservation.'),
  });
};

export const useBranchReservations = (
  restaurantId: number | null,
  branchId: number | null,
  filters: {
    status?: string;
    date?: string;
    from_date?: string;
    to_date?: string;
    page?: number;
  },
) =>
  useQuery({
    queryKey: ['branch-reservations', restaurantId, branchId, filters],
    queryFn: () => api.getBranchReservations(restaurantId!, branchId!, filters),
    enabled: !!restaurantId && !!branchId,
  });

export const useBranchReservationSummary = (
  restaurantId: number | null,
  branchId: number | null,
) =>
  useQuery({
    queryKey: ['branch-reservation-summary', restaurantId, branchId],
    queryFn: () => api.getBranchReservationSummary(restaurantId!, branchId!),
    enabled: !!restaurantId && !!branchId,
    staleTime: 30_000,
  });

export const useBranchBookingLoad = (
  restaurantId: number | null,
  branchId: number | null,
  date: string,
) =>
  useQuery({
    queryKey: ['branch-booking-load', restaurantId, branchId, date],
    queryFn: () => api.getBranchBookingLoad(restaurantId!, branchId!, date),
    enabled: !!restaurantId && !!branchId && !!date,
    staleTime: 15_000,
  });

export const useBranchBookingLoadRange = (
  restaurantId: number | null,
  branchId: number | null,
  fromDate: string,
  toDate: string,
) =>
  useQuery({
    queryKey: ['branch-booking-load-range', restaurantId, branchId, fromDate, toDate],
    queryFn: () => api.getBranchBookingLoadRange(restaurantId!, branchId!, fromDate, toDate),
    enabled: !!restaurantId && !!branchId && !!fromDate && !!toDate,
    staleTime: 15_000,
  });

export const useUpdateBranchReservation = (restaurantId: number, branchId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: UpdateBranchReservationPayload & { id: number }) =>
      api.updateBranchReservation(restaurantId, branchId, id, payload),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['branch-reservations'] });
      qc.invalidateQueries({ queryKey: ['branch-reservation-summary'] });
      qc.invalidateQueries({ queryKey: ['branch-time-slots'] });
      qc.invalidateQueries({ queryKey: ['reservation', vars.id] });
      toast.success('Reservation updated.');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to update reservation.'),
  });
};

export const useCreateStaffReservation = (restaurantId: number, branchId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReservationPayload) =>
      api.createStaffReservation(restaurantId, branchId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branch-reservations'] });
      qc.invalidateQueries({ queryKey: ['branch-reservation-summary'] });
      qc.invalidateQueries({ queryKey: ['branch-time-slots'] });
      toast.success('Reservation created.');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to create reservation.'),
  });
};

export const useUpdateAdminReservation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: number;
      status: string;
      table?: number;
      internal_notes?: string;
      rejection_reason?: string;
    }) => api.updateAdminReservation(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-reservations'] });
      toast.success('Reservation updated.');
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to update reservation.'),
  });
};

export const useAdminReservations = (
  filters: {
    status?: string;
    date?: string;
    from_date?: string;
    to_date?: string;
    search?: string;
    page?: number;
  },
) =>
  useQuery({
    queryKey: ['admin-reservations', filters],
    queryFn: () => api.getAdminReservations(filters),
  });
