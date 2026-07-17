import api from '@/lib/axios';

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

function unwrap<T>(res: { data: ApiEnvelope<T> }): T {
  if (!res.data?.success) throw new Error(res.data?.message || 'Request failed');
  return res.data.data;
}

export type OwnerProfile = {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
};

export const ownerMeApi = {
  get: () => api.get<ApiEnvelope<OwnerProfile>>('/api/owner/me/').then(unwrap),
  update: (payload: { full_name?: string; phone?: string }) =>
    api.patch<ApiEnvelope<OwnerProfile>>('/api/owner/me/', payload).then(unwrap),
};
