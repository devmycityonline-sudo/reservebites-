import api from '@/lib/axios';
import type { AddressPayload, CustomerAddress } from '@/types/profile';

export const addressService = {
  getAll: () => api.get<CustomerAddress[]>('/api/profile/addresses/').then((res) => res.data),

  create: (data: AddressPayload) =>
    api.post<CustomerAddress>('/api/profile/addresses/', data).then((res) => res.data),

  update: (id: number, data: Partial<AddressPayload>) =>
    api.patch<CustomerAddress>(`/api/profile/addresses/${id}/`, data).then((res) => res.data),

  remove: (id: number) => api.delete(`/api/profile/addresses/${id}/`),

  setDefault: (id: number) =>
    api.post<CustomerAddress>(`/api/profile/addresses/${id}/set-default/`).then((res) => res.data),
};
