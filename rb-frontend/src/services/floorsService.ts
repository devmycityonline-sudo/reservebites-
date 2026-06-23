import type { AxiosError, AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type { Floor, FloorReorderEntry, FloorWrite } from '@/types/floor';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
  errors?: Record<string, string[] | string>;
  count?: number;
};

export class FloorsApiError extends Error {
  status?: number;
  fieldErrors?: Record<string, string[] | string>;

  constructor(message: string, status?: number, fieldErrors?: Record<string, string[] | string>) {
    super(message);
    this.name = 'FloorsApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new FloorsApiError(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data;
}

function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  if (!response?.data?.success) {
    throw new FloorsApiError(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data ?? [];
}

function toFloorsApiError(err: unknown): FloorsApiError {
  if (err instanceof FloorsApiError) return err;
  const axiosErr = err as AxiosError<ApiEnvelope<unknown>>;
  const status = axiosErr.response?.status;
  const data = axiosErr.response?.data;
  const message = String(data?.message || data?.error || axiosErr.message || 'Request failed');
  return new FloorsApiError(message, status, data?.errors);
}

function floorsBase(restaurantId: number, branchId: number) {
  return `/api/restaurants/my/${restaurantId}/branches/${branchId}/floors`;
}

export const listFloors = (restaurantId: number, branchId: number) =>
  api
    .get<ApiEnvelope<Floor[]>>(`${floorsBase(restaurantId, branchId)}/`)
    .then(unwrapList)
    .catch((err) => {
      throw toFloorsApiError(err);
    });

export const createFloor = (restaurantId: number, branchId: number, body: FloorWrite) =>
  api
    .post<ApiEnvelope<Floor>>(`${floorsBase(restaurantId, branchId)}/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toFloorsApiError(err);
    });

export const updateFloor = (
  restaurantId: number,
  branchId: number,
  floorId: number,
  body: FloorWrite,
) =>
  api
    .patch<ApiEnvelope<Floor>>(`${floorsBase(restaurantId, branchId)}/${floorId}/`, body)
    .then(unwrap)
    .catch((err) => {
      throw toFloorsApiError(err);
    });

export const deleteFloor = (restaurantId: number, branchId: number, floorId: number) =>
  api
    .delete<ApiEnvelope<{ id: number }>>(`${floorsBase(restaurantId, branchId)}/${floorId}/`)
    .then(unwrap)
    .catch((err) => {
      throw toFloorsApiError(err);
    });

export const reorderFloors = (
  restaurantId: number,
  branchId: number,
  floors: FloorReorderEntry[],
) =>
  api
    .post<ApiEnvelope<Floor[]>>(`${floorsBase(restaurantId, branchId)}/reorder/`, { floors })
    .then(unwrapList)
    .catch((err) => {
      throw toFloorsApiError(err);
    });

export function getFloorFieldError(err: unknown, field: string): string | null {
  if (!(err instanceof FloorsApiError) || !err.fieldErrors) return null;
  const value = err.fieldErrors[field];
  if (Array.isArray(value)) return value[0] ?? null;
  if (typeof value === 'string') return value;
  return null;
}
