import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { format, parseISO } from 'date-fns';

import PanelLayout, { type PanelNotification } from '@/components/panel/PanelLayout';
import { useAuth } from '@/context/AuthContext';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { fetchPendingRestaurants, getNotifications } from '@/services/ownerRegisterService';
import { adminPlatformApi } from '@/services/adminPlatformService';
import { saasBillingApi } from '@/services/saasBillingApi';
import api from '@/lib/axios';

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

  const { data: saasBillingConfig } = useQuery({
    queryKey: ['admin-saas-billing-config'],
    queryFn: () => saasBillingApi.adminGetBillingConfig(),
    enabled: isSuperAdmin,
  });

  const { data: platformGst } = useQuery({
    queryKey: ['admin-platform-gstin'],
    queryFn: async () => {
      const res = await api.get('/api/admin/platform-gstin/');
      return (res.data?.data ?? {}) as {
        configured?: boolean;
        warning?: string | null;
      };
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

  const offlineBillingBanner =
    isSuperAdmin && saasBillingConfig?.manual_offline_billing ? (
      <div
        role="alert"
        className="mb-4 flex items-start gap-3 rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-red-900 shadow-sm"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">
            Manual offline billing is ON — new activations skip payment verification
          </p>
          {saasBillingConfig.manual_offline_billing_reason ? (
            <p className="mt-1 text-sm">
              Reason: {saasBillingConfig.manual_offline_billing_reason}
            </p>
          ) : null}
          {saasBillingConfig.manual_offline_billing_enabled_at ? (
            <p className="mt-1 text-xs text-red-800">
              Enabled{' '}
              {format(
                parseISO(saasBillingConfig.manual_offline_billing_enabled_at),
                'dd MMM yyyy, h:mm a',
              )}
              {saasBillingConfig.manual_offline_billing_enabled_by_name
                ? ` by ${saasBillingConfig.manual_offline_billing_enabled_by_name}`
                : ''}
            </p>
          ) : null}
          <p className="mt-2 text-xs font-medium text-red-700">
            Turn off in Plans &amp; Billing → Offline billing when no longer needed.
          </p>
        </div>
      </div>
    ) : null;

  const platformGstBanner =
    platformGst && platformGst.configured === false ? (
      <div
        role="alert"
        className="mb-4 flex items-start gap-3 rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Platform GSTIN / state is blank</p>
          <p className="mt-1 text-sm">
            {platformGst.warning ||
              'Platform-fee tax will silently use CGST+SGST (intra-state) until both are set.'}
          </p>
          <p className="mt-2 text-xs font-medium">
            <Link to="/admin/tax" className="underline">
              Set both under Admin → GST Tax
            </Link>
          </p>
        </div>
      </div>
    ) : null;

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
      {platformGstBanner}
      {offlineBillingBanner}
      {children}
    </PanelLayout>
  );
};

export default AdminPanelLayout;
