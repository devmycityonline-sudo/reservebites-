import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  Bell,
  Bike,
  Calendar,
  CheckCircle2,
  Circle,
  Clock3,
  Headphones,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  Power,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import scooterImage from '@/assets/delivery_scooter.png';
import DeliveryRequireAuth from '@/components/auth/DeliveryRequireAuth';
import { useAuth } from '@/context/AuthContext';
import { deliveryAgentPortalApi } from '@/services/deliveryAgentPortalApi';
import { getNotifications, markNotificationRead } from '@/services/ownerRegisterService';
import type { DeliveryAgentRecord, PortalDeliveryOrder } from '@/types/deliveryAgentPortal';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { formatMoneyAmount } from '@/lib/formatMoney';

type AgentNotification = {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at?: string;
};

const REVIEW_STEPS = [
  { key: 'received', label: 'Application received', desc: 'Documents uploaded' },
  { key: 'review', label: 'Admin review', desc: 'Usually 24–48 hours' },
  { key: 'deliver', label: 'Start delivering', desc: 'Go online & earn' },
] as const;

const statusLabel = (status: string): 'Pending' | 'Picked' | 'Delivered' => {
  if (status === 'delivered' || status === 'completed') return 'Delivered';
  if (status === 'picked_up') return 'Picked';
  return 'Pending';
};

const statusTone = (status: string) => {
  const label = statusLabel(status);
  if (label === 'Delivered') return 'bg-emerald-100 text-emerald-700';
  if (label === 'Picked') return 'bg-amber-100 text-amber-700';
  return 'bg-red-100 text-[#E23744]';
};

const formatVehicle = (type?: string) =>
  type ? type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ') : '—';

const ProfileStat = ({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) => (
  <div className="rounded-2xl border border-white/80 bg-white/90 p-4 shadow-sm backdrop-blur-sm">
    <div className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-red-50 text-[#E23744]">
      <Icon className="h-4 w-4" />
    </div>
    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
    <p className="mt-0.5 text-sm font-bold text-gray-900">{value}</p>
  </div>
);

const ApplicationStatusHero = ({
  agent,
  justRegistered,
  onEditApplication,
}: {
  agent: DeliveryAgentRecord;
  justRegistered: boolean;
  onEditApplication?: () => void;
}) => {
  if (agent.status === 'approved') return null;

  const submittedAt = agent.created_at
    ? new Date(agent.created_at).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  const activeStep = agent.status === 'rejected' ? 1 : 1;

  if (agent.status === 'rejected') {
    return (
      <section className="overflow-hidden rounded-3xl border border-red-100 bg-gradient-to-br from-red-50 via-white to-rose-50 shadow-lg shadow-red-100/50">
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-red-100 text-red-600">
              <XCircle className="h-7 w-7" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-widest text-red-500">Application status</p>
              <h2 className="mt-1 text-xl font-extrabold text-gray-900">Not approved</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                Unfortunately your delivery partner application was not approved at this time.
              </p>
              {agent.rejection_reason ? (
                <div className="mt-4 rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-red-500">Reason from admin</p>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-gray-800">{agent.rejection_reason}</p>
                </div>
              ) : null}
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            {onEditApplication ? (
              <button
                type="button"
                onClick={onEditApplication}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-200 hover:bg-red-700"
              >
                Edit & resubmit application
              </button>
            ) : null}
            <a
              href="mailto:support@reservebites.com"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
            >
              <Headphones className="h-4 w-4" />
              Contact support
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-amber-100/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 shadow-xl shadow-amber-100/40">
      <div className="relative px-5 pb-5 pt-6">
        <div className="absolute -right-6 -top-8 h-32 w-32 rounded-full bg-yellow-300/30 blur-2xl" />
        <div className="absolute -left-4 bottom-0 h-24 w-24 rounded-full bg-[#E23744]/10 blur-2xl" />

        <div className="relative flex gap-4">
          <div className="hidden shrink-0 sm:block">
            <img src={scooterImage} alt="" className="h-24 w-24 object-contain drop-shadow-lg" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <Sparkles className="h-3.5 w-3.5" />
              {justRegistered ? 'Welcome aboard!' : 'Partner application'}
            </div>
            <h2 className="mt-2 text-xl font-extrabold leading-tight text-gray-900 sm:text-2xl">
              {justRegistered ? 'Application submitted successfully' : 'We\'re reviewing your profile'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              {justRegistered
                ? 'Great job! Our team will verify your documents and notify you here once you\'re approved to deliver.'
                : 'Hang tight — admin is verifying your documents. You\'ll get a notification when you can go online.'}
            </p>
            {submittedAt ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/80 px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm">
                <Calendar className="h-3.5 w-3.5 text-[#E23744]" />
                Submitted {submittedAt}
              </p>
            ) : null}
          </div>
        </div>

        {/* Progress timeline */}
        <div className="relative mt-8">
          <div className="absolute left-5 right-5 top-5 hidden h-0.5 bg-gray-200 sm:block" />
          <div
            className="absolute left-5 top-5 hidden h-0.5 bg-gradient-to-r from-emerald-500 to-amber-400 transition-all sm:block"
            style={{ width: `calc(${((activeStep + 1) / REVIEW_STEPS.length) * 100}% - 2.5rem)` }}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            {REVIEW_STEPS.map((step, index) => {
              const done = index <= activeStep;
              const current = index === activeStep;
              return (
                <div
                  key={step.key}
                  className={cn(
                    'relative rounded-2xl border p-4 transition-all',
                    current
                      ? 'border-amber-200 bg-white shadow-md ring-2 ring-amber-100'
                      : done
                        ? 'border-emerald-100 bg-white/90'
                        : 'border-gray-100 bg-white/60',
                  )}
                >
                  <div className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
                    <div
                      className={cn(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-full border-2',
                        done && !current && 'border-emerald-500 bg-emerald-50 text-emerald-600',
                        current && 'border-amber-400 bg-amber-50 text-amber-600',
                        !done && !current && 'border-gray-200 bg-gray-50 text-gray-300',
                      )}
                    >
                      {done && !current ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : current ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className={cn('text-sm font-bold', current ? 'text-gray-900' : 'text-gray-700')}>
                        {step.label}
                      </p>
                      <p className="text-xs text-gray-500">{step.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

const PendingProfileSection = ({ agent }: { agent: DeliveryAgentRecord }) => {
  const isRejected = agent.status === 'rejected';

  return (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <h3 className="text-base font-bold text-gray-900">Your application details</h3>
      <span
        className={cn(
          'rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide',
          isRejected ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700',
        )}
      >
        {isRejected ? 'Rejected' : 'Pending'}
      </span>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <ProfileStat icon={MapPin} label="City" value={agent.city} />
      <ProfileStat icon={Bike} label="Vehicle" value={formatVehicle(agent.vehicle_type)} />
      <ProfileStat icon={Phone} label="Phone" value={agent.phone} />
      <ProfileStat icon={Mail} label="Email" value={agent.email} />
    </div>

    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-400">What happens next?</p>
      <ul className="mt-3 space-y-3">
        {[
          { icon: ShieldCheck, text: 'Admin verifies your ID, license & bank details' },
          { icon: Bell, text: 'You\'ll get a notification when approved' },
          { icon: Power, text: 'Then go online and start accepting deliveries' },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 text-sm text-gray-600">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-red-50 text-[#E23744]">
              <Icon className="h-3.5 w-3.5" />
            </span>
            {text}
          </li>
        ))}
      </ul>
    </div>

    <div className="rounded-2xl bg-gradient-to-r from-[#E23744] to-[#c62828] p-4 text-white shadow-lg shadow-red-200/50">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/20">
          <Clock3 className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold">Estimated review time</p>
          <p className="text-xs text-white/85">Most applications are reviewed within 24–48 hours</p>
        </div>
      </div>
    </div>
  </div>
  );
};

const DashboardHeader = ({
  initials,
  name,
  isApproved,
  agent,
  unreadCount,
  notifications,
  onNotificationClick,
  onLogout,
}: {
  initials: string;
  name: string;
  isApproved: boolean;
  agent: DeliveryAgentRecord | null;
  unreadCount: number;
  notifications: AgentNotification[];
  onNotificationClick: (n: AgentNotification) => void;
  onLogout: () => void;
}) => (
  <header className="relative overflow-hidden bg-gradient-to-br from-[#E23744] via-[#e84550] to-[#c62828] pb-8 pt-4 text-white shadow-lg">
    <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
    <div className="absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-black/10 blur-2xl" />

    <div className="relative mx-auto max-w-lg px-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/20 text-sm font-bold ring-2 ring-white/30 backdrop-blur-sm">
              {initials}
            </div>
            {isApproved && agent?.is_available ? (
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#E23744] bg-emerald-400" />
            ) : null}
          </div>
          <div>
            <p className="text-xs font-medium text-white/75">Delivery Partner</p>
            <p className="text-lg font-bold leading-tight">{name}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isApproved ? (
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-bold shadow-sm',
                agent?.is_available ? 'bg-white text-[#E23744]' : 'bg-black/25 text-white',
              )}
            >
              {agent?.is_available ? '● Online' : 'Offline'}
            </span>
          ) : (
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur-sm">
              {agent?.status === 'rejected' ? 'Rejected' : 'Under review'}
            </span>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="relative rounded-xl bg-white/15 p-2.5 backdrop-blur-sm transition hover:bg-white/25">
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-yellow-300 px-1 text-[10px] font-bold text-gray-900">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 rounded-2xl border-0 p-0 shadow-xl">
              <div className="rounded-t-2xl bg-gradient-to-r from-[#E23744] to-[#c62828] px-4 py-3 text-white">
                <p className="text-sm font-bold">Notifications</p>
                <p className="text-xs text-white/80">Application & delivery updates</p>
              </div>
              {notifications.length > 0 ? (
                <div className="max-h-72 overflow-y-auto">
                  {notifications.slice(0, 10).map((item) => (
                    <DropdownMenuItem
                      key={item.id}
                      className="cursor-pointer rounded-none border-b border-gray-50 px-4 py-3 last:border-0 focus:bg-red-50"
                      onClick={() => onNotificationClick(item)}
                    >
                      <div className="w-full">
                        <div className="flex items-center gap-2">
                          <p className={cn('text-sm text-gray-900', !item.is_read && 'font-bold')}>
                            {item.title}
                          </p>
                          {!item.is_read ? <span className="h-2 w-2 rounded-full bg-[#E23744]" /> : null}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-gray-600 line-clamp-2">{item.message}</p>
                        {item.created_at ? (
                          <p className="mt-1.5 text-[10px] font-medium text-gray-400">
                            {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                          </p>
                        ) : null}
                      </div>
                    </DropdownMenuItem>
                  ))}
                </div>
              ) : (
                <p className="px-4 py-8 text-center text-sm text-gray-500">No notifications yet</p>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl bg-white/15 p-2.5 backdrop-blur-sm transition hover:bg-white/25"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!isApproved && agent ? (
        <p className="mt-4 text-sm text-white/90">
          {agent.status === 'rejected'
            ? 'Your application needs attention — see details below.'
            : 'Complete onboarding is almost done. We\'ll notify you when you can start earning.'}
        </p>
      ) : isApproved ? (
        <p className="mt-4 text-sm text-white/90">
          {agent?.city} · {formatVehicle(agent?.vehicle_type)}
        </p>
      ) : null}
    </div>

    <div className="absolute -bottom-px left-0 right-0 h-6 rounded-t-[1.75rem] bg-[#f4f5f7]" />
  </header>
);

const DeliveryAgentDashboardPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [agent, setAgent] = useState<DeliveryAgentRecord | null>(null);
  const [orders, setOrders] = useState<PortalDeliveryOrder[]>([]);
  const [notifications, setNotifications] = useState<AgentNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [justRegistered, setJustRegistered] = useState(
    () => sessionStorage.getItem('da_just_registered') === '1',
  );

  const isApproved = agent?.status === 'approved';

  const load = useCallback(async () => {
    try {
      const meRes = await deliveryAgentPortalApi.me();
      setAgent(meRes.data);

      if (meRes.data.status === 'approved') {
        const ordersRes = await deliveryAgentPortalApi.myOrders();
        setOrders(ordersRes.data);
      } else {
        setOrders([]);
      }

      const notifRes = await getNotifications();
      setNotifications(notifRes.data.notifications || []);
    } catch {
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (agent?.status === 'approved') {
      navigate('/delivery-agent/home', { replace: true });
    }
  }, [agent?.status, navigate]);

  useEffect(() => {
    if (!justRegistered) return;
    sessionStorage.removeItem('da_just_registered');
  }, [justRegistered]);

  useEffect(() => {
    if (!agent || agent.status !== 'pending') return;

    const checkApproval = async () => {
      try {
        const { data } = await deliveryAgentPortalApi.me();
        if (data.status === 'approved') {
          toast.success('Your application has been approved! You can now start delivering.');
          navigate('/delivery-agent/home', { replace: true });
        }
      } catch {
        // ignore polling errors
      }
    };

    const interval = window.setInterval(() => void checkApproval(), 15000);
    return () => window.clearInterval(interval);
  }, [agent?.status, navigate]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => !['delivered', 'completed', 'cancelled'].includes(o.status)),
    [orders],
  );

  const toggleAvailability = async () => {
    if (!isApproved) {
      toast.error('Your account must be approved before going online.');
      return;
    }
    try {
      const { data } = await deliveryAgentPortalApi.toggleAvailability();
      setAgent(data);
      toast.success(data.is_available ? 'You are online' : 'You are offline');
    } catch {
      toast.error('Could not update availability');
    }
  };

  const handleNotificationClick = async (notification: AgentNotification & { redirect_url?: string }) => {
    try {
      if (!notification.is_read) {
        await markNotificationRead(notification.id);
        void load();
      }
    } catch {
      // ignore
    }
    if (notification.redirect_url) {
      navigate(notification.redirect_url);
    }
  };

  const initials = (agent?.name || user?.full_name || 'A')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const displayName = agent?.name || user?.full_name || 'Partner';

  return (
    <DeliveryRequireAuth>
      <div className="min-h-screen bg-[#f4f5f7] pb-10">
        <DashboardHeader
          initials={initials}
          name={displayName}
          isApproved={isApproved}
          agent={agent}
          unreadCount={unreadCount}
          notifications={notifications}
          onNotificationClick={(n) => void handleNotificationClick(n)}
          onLogout={() => void logout('/delivery-agent')}
        />

        <main className="mx-auto -mt-2 max-w-lg space-y-5 px-4">
          {loading ? (
            <div className="space-y-4 pt-2">
              <div className="h-48 animate-pulse rounded-3xl bg-white shadow-sm" />
              <div className="grid grid-cols-2 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />
                ))}
              </div>
            </div>
          ) : agent ? (
            <>
              <ApplicationStatusHero
                agent={agent}
                justRegistered={justRegistered}
                onEditApplication={
                  agent.status === 'rejected'
                    ? () => navigate('/delivery-agent/application/edit')
                    : undefined
                }
              />

              {isApproved ? (
                <>
                  <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white p-5 shadow-lg shadow-gray-200/50">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Availability</p>
                        <p className="mt-1 text-lg font-extrabold text-gray-900">
                          {agent.is_available ? 'Ready for orders' : 'You\'re offline'}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {agent.is_available
                            ? 'New delivery requests will appear below'
                            : 'Go online to start receiving orders'}
                        </p>
                      </div>
                      <Button
                        onClick={toggleAvailability}
                        size="lg"
                        className={cn(
                          'h-12 rounded-2xl px-5 font-bold shadow-md',
                          agent.is_available
                            ? 'bg-gray-100 text-gray-800 shadow-gray-200 hover:bg-gray-200'
                            : 'bg-[#E23744] text-white shadow-red-200 hover:bg-[#cb2f3b]',
                        )}
                      >
                        <Power className="mr-2 h-4 w-4" />
                        {agent.is_available ? 'Go Offline' : 'Go Online'}
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <div>
                      <h2 className="text-lg font-extrabold text-gray-900">Active deliveries</h2>
                      <p className="text-sm text-gray-500">{activeOrders.length} order{activeOrders.length !== 1 ? 's' : ''} in progress</p>
                    </div>
                  </div>

                  {activeOrders.length === 0 ? (
                    <div className="overflow-hidden rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center shadow-sm">
                      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-red-50">
                        <Package className="h-8 w-8 text-[#E23744]" />
                      </div>
                      <p className="mt-4 text-lg font-bold text-gray-900">No active deliveries</p>
                      <p className="mx-auto mt-2 max-w-xs text-sm text-gray-500">
                        {agent.is_available
                          ? 'You\'re online! Orders will show up here when assigned.'
                          : 'Switch to online mode to receive delivery requests.'}
                      </p>
                    </div>
                  ) : (
                    activeOrders.map((order) => (
                      <article
                        key={order.id}
                        className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-lg shadow-gray-200/40"
                      >
                        <div className="flex items-center justify-between bg-gradient-to-r from-gray-50 to-white px-5 py-4">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
                              Order #{order.order_number}
                            </p>
                            <p className="font-bold text-gray-900">{order.restaurant_name}</p>
                          </div>
                          <span className={cn('rounded-full px-3 py-1 text-xs font-bold', statusTone(order.status))}>
                            {statusLabel(order.status)}
                          </span>
                        </div>

                        <div className="space-y-4 p-5 text-sm">
                          <div className="flex items-start gap-3 rounded-2xl bg-gray-50 p-3">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E23744]" />
                            <div>
                              <p className="font-semibold text-gray-900">{order.customer_name}</p>
                              <p className="mt-0.5 text-gray-600">{order.delivery_address_full || 'Address not available'}</p>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-gray-100 p-3">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">Order items</p>
                            <ul className="space-y-1.5">
                              {order.items.map((item) => (
                                <li key={`${item.menu_item_name}-${item.quantity}`} className="flex justify-between text-gray-700">
                                  <span>{item.quantity}× {item.menu_item_name}</span>
                                  <span className="font-semibold">₹{formatMoneyAmount(item.item_total)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex items-center justify-between border-t border-gray-100 pt-4">
                            <div>
                              <p className="text-xs text-gray-500">Total earnings</p>
                              <p className="text-xl font-extrabold text-[#E23744]">₹{order.total_amount}</p>
                            </div>
                            {order.customer_phone ? (
                              <a
                                href={`tel:${order.customer_phone}`}
                                className="inline-flex items-center gap-2 rounded-xl bg-[#E23744] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-red-200 hover:bg-[#cb2f3b]"
                              >
                                <Phone className="h-4 w-4" /> Call customer
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </>
              ) : (
                <PendingProfileSection agent={agent} />
              )}
            </>
          ) : (
            <div className="rounded-3xl bg-white p-10 text-center shadow-sm">
              <p className="text-sm text-gray-500">Could not load your profile.</p>
            </div>
          )}
        </main>
      </div>
    </DeliveryRequireAuth>
  );
};

export default DeliveryAgentDashboardPage;
