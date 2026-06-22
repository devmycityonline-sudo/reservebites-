import api from '@/lib/axios';

export type AreaAdmin = {
  id: number;
  user_id: number;
  email: string;
  full_name: string;
  cities: string[];
  states: string[];
  areas: string[];
  created_at?: string;
};

export const fetchAreaAdmins = () =>
  api.get<AreaAdmin[]>('/api/admin/area-admins/');

export const createOrUpdateAreaAdmin = (payload: {
  email: string;
  full_name?: string;
  cities: string[];
  states: string[];
  areas?: string[];
}) => api.post<AreaAdmin>('/api/admin/area-admins/', payload);

export const updateAreaAdmin = (id: number, payload: {
  email?: string;
  cities: string[];
  states: string[];
  areas?: string[];
}) => api.patch<AreaAdmin>(`/api/admin/area-admins/${id}/`, payload);

export const deleteAreaAdmin = (id: number) =>
  api.delete(`/api/admin/area-admins/${id}/`);
