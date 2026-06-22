import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import PanelLayout, { type PanelNotification } from '@/components/panel/PanelLayout';
import { useAuth } from '@/context/AuthContext';
import { fetchPendingRestaurants } from '@/services/ownerRegisterService';

type AdminPanelLayoutProps = {
  children: React.ReactNode;
};

const AdminPanelLayout = ({ children }: AdminPanelLayoutProps) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState<PanelNotification[]>([]);

  const loadNotifications = useCallback(async () => {
    if (user?.role !== 'super_admin') return;
    try {
      const { data } = await fetchPendingRestaurants();
      setNotifications(
        data.map((row) => ({
          id: String(row.id),
          title: 'Approval needed',
          description: `${row.name} — ${row.owner_name}`,
          href: '/admin/restaurants/pending',
          createdAt: row.submitted_at,
        })),
      );
    } catch {
      setNotifications([]);
    }
  }, [user?.role]);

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
    () => user?.full_name || user?.username || user?.email?.split('@')[0] || 'Admin',
    [user],
  );

  const handleLogout = async () => {
    await logout('/admin/login');
  };

  return (
    <PanelLayout
      role="admin"
      brand="ReserveBites Admin"
      profileName={profileName}
      notificationItems={user?.role === 'super_admin' ? notifications : []}
      isSuperAdmin={user?.role === 'super_admin'}
      onLogout={handleLogout}
    >
      {children}
    </PanelLayout>
  );
};

export default AdminPanelLayout;
