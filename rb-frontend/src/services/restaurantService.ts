import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  Branch,
  BranchWrite,
  Restaurant,
  RestaurantListItem,
  RestaurantStats,
  RestaurantUpdate,
} from '@/types/restaurant';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  count?: number;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data;
}

function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data ?? [];
}

export function getActiveRestaurantId(): number | null {
  const stored = localStorage.getItem('rb_owner_active_restaurant_id');
  if (!stored) return null;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getActiveBranchId(): number | null {
  const stored = localStorage.getItem('rb_owner_active_branch_id');
  if (!stored) return null;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? parsed : null;
}

export function setActiveRestaurantAndBranch(restaurantId: number, branchId: number) {
  localStorage.setItem('rb_owner_active_restaurant_id', String(restaurantId));
  localStorage.setItem('rb_owner_active_branch_id', String(branchId));
}

export function syncOwnerSessionFromAuthUser(user: {
  role?: string;
  restaurant?: { id: number } | null;
  branch?: { id: number } | null;
  branches?: { id: number }[];
}) {
  if (user.role !== 'restaurant_owner' || !user.restaurant?.id) return;
  // Keep the owner's selected restaurant when they manage multiple outlets.
  if (getActiveRestaurantId()) return;
  const branchId = user.branch?.id ?? (user.branches?.length === 1 ? user.branches[0].id : null);
  if (branchId) {
    setActiveRestaurantAndBranch(user.restaurant.id, branchId);
  } else {
    localStorage.setItem('rb_owner_active_restaurant_id', String(user.restaurant.id));
  }
}

export function clearActiveRestaurantAndBranch() {
  localStorage.removeItem('rb_owner_active_restaurant_id');
  localStorage.removeItem('rb_owner_active_branch_id');
}

export const getMyRestaurants = () =>
  api.get<ApiEnvelope<RestaurantListItem[]>>('/api/restaurants/my/').then(unwrapList);

export const getMyRestaurant = (id: number) =>
  api.get<ApiEnvelope<Restaurant>>(`/api/restaurants/my/${id}/`).then(unwrap);

export const updateRestaurant = (id: number, body: RestaurantUpdate) =>
  api.patch<ApiEnvelope<Restaurant>>(`/api/restaurants/my/${id}/`, body).then(unwrap);

export const uploadRestaurantImage = (restaurantId: number, file: File, kind: 'logo' | 'banner') => {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('kind', kind);
  return api
    .post<ApiEnvelope<{ url: string; kind: string }>>(
      `/api/restaurants/my/${restaurantId}/upload-image/`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    .then(unwrap);
};

export const getRestaurantStats = (id: number) =>
  api.get<ApiEnvelope<RestaurantStats>>(`/api/restaurants/my/${id}/stats/`).then(unwrap);

export const getBranches = (restaurantId: number) =>
  api
    .get<ApiEnvelope<Branch[]>>(`/api/restaurants/my/${restaurantId}/branches/`)
    .then(unwrapList);

export const createBranch = (restaurantId: number, body: BranchWrite) =>
  api
    .post<ApiEnvelope<Branch>>(`/api/restaurants/my/${restaurantId}/branches/`, body)
    .then(unwrap);

export const updateBranch = (restaurantId: number, branchId: number, body: BranchWrite) =>
  api
    .patch<ApiEnvelope<Branch>>(`/api/restaurants/my/${restaurantId}/branches/${branchId}/`, body)
    .then(unwrap);

export const deleteBranch = (restaurantId: number, branchId: number) =>
  api
    .delete<ApiEnvelope<null>>(`/api/restaurants/my/${restaurantId}/branches/${branchId}/`)
    .then(unwrap);

export const setPrimaryBranch = (restaurantId: number, branchId: number) =>
  api
    .post<ApiEnvelope<Branch>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/set_primary/`,
    )
    .then(unwrap);

export const toggleBranchActive = (restaurantId: number, branchId: number) =>
  api
    .post<ApiEnvelope<Branch>>(
      `/api/restaurants/my/${restaurantId}/branches/${branchId}/toggle_active/`,
    )
    .then(unwrap);
