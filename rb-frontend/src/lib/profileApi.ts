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

  listAddresses: () =>
    api.get<CustomerAddress[]>('/api/profile/addresses/').then((res) => res.data),

  createAddress: (payload: AddressPayload) =>
    api.post<CustomerAddress>('/api/profile/addresses/', payload).then((res) => res.data),

  updateAddress: (id: number, payload: Partial<AddressPayload>) =>
    api.patch<CustomerAddress>(`/api/profile/addresses/${id}/`, payload).then((res) => res.data),

  deleteAddress: (id: number) => api.delete(`/api/profile/addresses/${id}/`),
};
