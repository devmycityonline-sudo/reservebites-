import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import PanelLayout, { type PanelNotification } from '@/components/panel/PanelLayout';
import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { fetchPendingRestaurants, getNotifications } from '@/services/ownerRegisterService';
import { adminPlatformApi } from '@/services/adminPlatformService';

type AdminPanelLayoutProps = {
  children: React.ReactNode;
};

const AdminPanelLayout = ({ children }: AdminPanelLayoutProps) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isSuperAdmin, isAreaAdmin } = useAdminPermissions();
  const [notifications, setNotifications] = useState<PanelNotification[]>([]);

  const { data: profile } = useQuery({
    queryKey: ['admin-profile'],
    queryFn: async () => {
      const { data } = await adminPlatformApi.profileMe();
      return data;
    },
  });

  const loadNotifications = useCallback(async () => {
    try {
      const requests: [Promise<{ data: any[] }> | null, Promise<{ data: any }>] = [
        isSuperAdmin ? fetchPendingRestaurants() : null,
        getNotifications(),
      ];
      const [pendingRes, notifRes] = await Promise.all(requests);

      const restaurantItems: PanelNotification[] = (pendingRes?.data ?? []).map((row) => ({
        id: `restaurant-${row.id}`,
        title: 'Restaurant approval needed',
        description: `${row.name} — ${row.owner_name}`,
        href: '/admin/restaurants/pending',
        createdAt: row.submitted_at,
      }));

      const inAppItems: PanelNotification[] = (notifRes.data.notifications || [])
        .filter((n: { is_read?: boolean }) => !n.is_read)
        .map((n: { id: number; title: string; message: string; redirect_url?: string; created_at?: string }) => ({
          id: `notification-${n.id}`,
          title: n.title,
          description: n.message,
          href: n.redirect_url || '/admin/agents',
          createdAt: n.created_at,
        }));

      const merged = [...inAppItems, ...restaurantItems].sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });

      setNotifications(merged);
    } catch {
      setNotifications([]);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadNotifications();
    const interval = window.setInterval(loadNotifications, 60_000);
    const onRefresh = () => loadNotifications();
    window.addEventListener('rb-admin-notifications-refresh', onRefresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('rb-admin-notifications-refresh', onRefresh);
    };
  }, [loadNotifications]);

  const profileName = useMemo(
    () =>
      profile?.full_name ||
      user?.full_name ||
      user?.username ||
      user?.email?.split('@')[0] ||
      'Admin',
    [profile?.full_name, user],
  );

  const handleLogout = async () => {
    await logout('/admin/login');
  };

  const profileRole =
    profile?.role_label ||
    (isSuperAdmin ? 'Super Admin' : isAreaAdmin ? 'Area Admin' : 'Admin');

  return (
    <PanelLayout
      role="admin"
      brand="ReserveBites Admin"
      profileName={profileName}
      profileRole={profileRole}
      notificationItems={notifications}
      isSuperAdmin={isSuperAdmin}
      isAreaAdmin={isAreaAdmin}
      onLogout={handleLogout}
    >
      {children}
    </PanelLayout>
  );
};

export default AdminPanelLayout;
