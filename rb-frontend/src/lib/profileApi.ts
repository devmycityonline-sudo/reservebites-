import api from '@/lib/axios';
import type {
  AddressPayload,
  CustomerAddress,
  ProfileResponse,
  ProfileUpdatePayload,
} from '@/types/profile';

export const profileApi = {
  get: () => api.get<ProfileResponse>('/api/profile/').then((res) => res.data),

  update: (payload: ProfileUpdatePayload) =>
    api.patch<ProfileResponse>('/api/profile/', payload).then((res) => res.data),

  uploadPhoto: (file: File) => {
    const body = new FormData();
    body.append('photo', file);
    return api
      .post<ProfileResponse>('/api/profile/photo/', body)
      .then((res) => res.data);
  },

  deletePhoto: () =>
    api.delete<ProfileResponse>('/api/profile/photo/').then((res) => res.data),

  listAddresses: () =>
    api.get<CustomerAddress[]>('/api/profile/addresses/').then((res) => res.data),

  createAddress: (payload: AddressPayload) =>
    api.post<CustomerAddress>('/api/profile/addresses/', payload).then((res) => res.data),

  updateAddress: (id: number, payload: Partial<AddressPayload>) =>
    api.patch<CustomerAddress>(`/api/profile/addresses/${id}/`, payload).then((res) => res.data),

  deleteAddress: (id: number) => api.delete(`/api/profile/addresses/${id}/`),

  listVehicles: () =>
    api.get<import('@/types/profile').CustomerVehicle[]>('/api/profile/vehicles/').then((res) => res.data),

  createVehicle: (payload: import('@/types/profile').VehiclePayload) =>
    api.post<import('@/types/profile').CustomerVehicle>('/api/profile/vehicles/', payload).then((res) => res.data),

  updateVehicle: (id: number, payload: Partial<import('@/types/profile').VehiclePayload>) =>
    api.patch<import('@/types/profile').CustomerVehicle>(`/api/profile/vehicles/${id}/`, payload).then((res) => res.data),

  deleteVehicle: (id: number) => api.delete(`/api/profile/vehicles/${id}/`),

  setDefaultVehicle: (id: number) =>
    api.patch<import('@/types/profile').CustomerVehicle>(`/api/profile/vehicles/${id}/set-default/`).then((res) => res.data),
};
