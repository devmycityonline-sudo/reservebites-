import api from '@/lib/axios';
import { postMultipart } from '@/lib/multipartUpload';
import type {
  DeliveryAgentAdminDetail,
  DeliveryAgentLoginResponse,
  DeliveryAgentRecord,
  DeliveryAgentSelfProfile,
  PortalDeliveryOrder,
  UnifiedDeliveryAgentRecord,
} from '@/types/deliveryAgentPortal';

export const deliveryAgentPortalApi = {
  sendRegisterEmailOtp: (email: string) =>
    api.post<{ detail: string }>('/api/delivery-agent/register/send-email-otp/', { email }),

  verifyRegisterEmail: (email: string, otp: string) =>
    api.post<{ detail: string; email: string }>('/api/delivery-agent/register/verify-email/', { email, otp }),

  register: (formData: FormData) =>
    postMultipart<DeliveryAgentLoginResponse & { detail: string }>('/api/delivery-agent/register/', formData),

  sendOtp: (email: string) =>
    api.post<{ detail: string }>('/api/delivery-agent/send-otp/', { email }),

  verifyOtp: (email: string, otp: string) =>
    api.post<DeliveryAgentLoginResponse>('/api/delivery-agent/verify-otp/', { email, otp }),

  me: () => api.get<DeliveryAgentSelfProfile>('/api/delivery-agent/me/'),

  resubmitApplication: (formData: FormData) =>
    postMultipart<{ agent: DeliveryAgentSelfProfile; detail: string }>(
      '/api/delivery-agent/application/resubmit/',
      formData,
      'PATCH',
    ),

  setAvailability: (is_available: boolean) =>
    api.patch<DeliveryAgentRecord>('/api/delivery-agent/availability/', { is_available }),

  toggleAvailability: () => api.patch<DeliveryAgentRecord>('/api/delivery-agent/availability/', {}),

  myOrders: () => api.get<PortalDeliveryOrder[]>('/api/delivery-agent/orders/'),
};

export const adminDeliveryAgentApi = {
  list: (status?: string) =>
    api.get<DeliveryAgentRecord[]>('/api/admin/delivery-agents/', {
      params: status ? { status } : {},
    }),

  listUnified: (status?: string) =>
    api.get<{ results: UnifiedDeliveryAgentRecord[] }>('/api/admin/delivery-agents/unified/', {
      params: status ? { status } : {},
    }),

  detail: (id: number) =>
    api.get<DeliveryAgentAdminDetail>(`/api/admin/delivery-agents/${id}/`),

  approve: (id: number) =>
    api.patch<DeliveryAgentRecord>(`/api/admin/delivery-agents/${id}/approve/`),

  reject: (id: number, reason: string) =>
    api.patch<DeliveryAgentRecord>(`/api/admin/delivery-agents/${id}/reject/`, { reason }),

  approveUnified: (unifiedId: string) =>
    api.post<UnifiedDeliveryAgentRecord>(
      `/api/admin/delivery-agents/unified/${unifiedId}/approve/`,
    ),

  rejectUnified: (unifiedId: string, reason: string) =>
    api.post<UnifiedDeliveryAgentRecord>(
      `/api/admin/delivery-agents/unified/${unifiedId}/reject/`,
      { reason },
    ),
};
