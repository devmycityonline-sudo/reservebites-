import { staffHttp } from '@/lib/staffHttp';

export type StaffNotification = {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  redirect_url: string;
  created_at: string;
};

export type ActiveWaiterCall = {
  notificationId: number;
  tableId: number | null;
  tableNumber: string;
  calledAt: string;
  restaurantName?: string;
  branchName?: string;
};

type NotificationsListResponse = {
  notifications: StaffNotification[];
  unread_count: number;
};

const TABLE_TITLE_RE = /^Table\s+(.+?)\s+needs a waiter/i;

export function waiterCallFromNotification(n: StaffNotification): ActiveWaiterCall {
  const match = TABLE_TITLE_RE.exec(n.title || '');
  return {
    notificationId: n.id,
    tableId: null,
    tableNumber: match?.[1]?.trim() || '?',
    calledAt: n.created_at,
  };
}

export async function fetchUnreadWaiterCalledNotifications(): Promise<StaffNotification[]> {
  const { data } = await staffHttp.get<NotificationsListResponse>('/api/notifications/', {
    params: { type: 'waiter_called', unread: 1, limit: 50 },
  });
  return Array.isArray(data?.notifications) ? data.notifications : [];
}

export async function markStaffNotificationRead(id: number): Promise<void> {
  await staffHttp.patch(`/api/notifications/${id}/read/`);
}
