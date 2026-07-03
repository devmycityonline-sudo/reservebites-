import { useCallback, useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  customerNotificationsApi,
  type CustomerNotification,
} from '@/services/customerNotificationsApi';
import { cn } from '@/lib/utils';

const POLL_MS = 30_000;

const CustomerNotificationBell = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const { data } = await customerNotificationsApi.list();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unread_count ?? 0);
    } catch {
      // Ignore when session expired or network blips.
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
    const interval = window.setInterval(() => void fetchNotifications(), POLL_MS);
    const onFocus = () => void fetchNotifications();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (open) {
      void fetchNotifications();
    }
  }, [open, fetchNotifications]);

  const handleNotificationClick = async (notification: CustomerNotification) => {
    try {
      if (!notification.is_read) {
        await customerNotificationsApi.markRead(notification.id);
        void fetchNotifications();
      }
    } catch {
      // Still navigate if mark-read fails.
    }
    if (notification.redirect_url) {
      navigate(notification.redirect_url);
    }
    setOpen(false);
  };

  const handleMarkAllRead = async () => {
    try {
      await customerNotificationsApi.markAllRead();
      void fetchNotifications();
    } catch {
      // Silent fail.
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 rounded-xl p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold text-gray-900">Notifications</p>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        {notifications.length > 0 ? (
          <div className="max-h-72 overflow-y-auto">
            {notifications.slice(0, 10).map((item) => (
              <DropdownMenuItem
                key={item.id}
                className="cursor-pointer rounded-none border-b px-4 py-3 last:border-b-0 focus:bg-orange-50"
                onClick={() => void handleNotificationClick(item)}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p
                      className={cn(
                        'truncate text-sm text-gray-900',
                        !item.is_read ? 'font-semibold' : 'font-normal',
                      )}
                    >
                      {item.title}
                    </p>
                    {!item.is_read ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">{item.message}</p>
                  {item.created_at ? (
                    <p className="mt-1 text-[10px] text-gray-400">
                      {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                    </p>
                  ) : null}
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        ) : (
          <p className="px-4 py-6 text-center text-sm text-gray-500">No new notifications</p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default CustomerNotificationBell;
