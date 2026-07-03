import api from '@/lib/axios';

export type CustomerNotification = {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  redirect_url: string;
  created_at: string;
};

export type CustomerNotificationsResponse = {
  notifications: CustomerNotification[];
  unread_count: number;
};

export const customerNotificationsApi = {
  list: () => api.get<CustomerNotificationsResponse>('/api/notifications/'),

  markRead: (id: number) => api.patch(`/api/notifications/${id}/read/`),

  markAllRead: () => api.patch('/api/notifications/read-all/'),
};
