import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  ChefHat,
  Loader2,
  LogOut,
  Monitor,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { cn } from '@/lib/utils';
import { saasBillingApi, type BranchDeviceUsage, type DeviceSessionRow } from '@/services/saasBillingApi';

function formatWhen(value: string | undefined | null) {
  if (!value) return '—';
  try {
    return format(new Date(value), 'd MMM yyyy, h:mm a');
  } catch {
    return value;
  }
}

function roleLabel(role: string) {
  if (role === 'owner') return 'Owner';
  if (role === 'staff') return 'Staff';
  if (role === 'kds') return 'KDS';
  return role;
}

function usagePercent(inUse: number, capacity: number) {
  if (capacity <= 0) return inUse > 0 ? 100 : 0;
  return Math.min(100, Math.round((inUse / Math.max(capacity, inUse)) * 100));
}

function UsageRing({
  inUse,
  capacity,
  label,
  icon: Icon,
  accent,
  overCapacity,
}: {
  inUse: number;
  capacity: number;
  label: string;
  icon: typeof Monitor;
  accent: string;
  overCapacity?: boolean;
}) {
  const over = Boolean(overCapacity || inUse > capacity);
  const pct = usagePercent(inUse, capacity);
  const free = Math.max(0, capacity - inUse);

  return (
    <div
      className={cn(
        'rounded-2xl border bg-white p-4 shadow-sm',
        over ? 'border-rose-200 ring-1 ring-rose-100' : 'border-slate-100',
      )}
      data-testid={`usage-ring-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', accent)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums text-slate-900">
            {inUse}
            <span className="text-base font-medium text-slate-400"> / {capacity}</span>
          </p>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        </div>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            over || pct >= 100 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500',
          )}
          style={{ width: `${over ? 100 : pct}%` }}
        />
      </div>
      <p className={cn('mt-2 text-xs', over ? 'font-semibold text-rose-700' : 'text-slate-500')}>
        {capacity <= 0 && inUse === 0
          ? 'No slots on your plan for this device type'
          : over
            ? `Over plan limit — ${inUse - capacity} more than entitled`
            : free > 0
              ? `${free} slot${free === 1 ? '' : 's'} available`
              : 'All slots in use'}
      </p>
    </div>
  );
}

function SessionCard({
  session,
  onRelease,
  releasing,
}: {
  session: DeviceSessionRow;
  onRelease: () => void;
  releasing: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-700">
            Slot {session.slot_number}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {roleLabel(session.role)}
          </span>
        </div>
        <p className="mt-2 truncate text-base font-semibold text-slate-900">{session.display_name}</p>
        <p className="mt-0.5 text-xs text-slate-500">Signed in {formatWhen(session.login_at)}</p>
        {session.last_seen ? (
          <p className="mt-0.5 text-xs text-slate-500">Last active {formatWhen(session.last_seen)}</p>
        ) : null}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0 rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
        disabled={releasing}
        onClick={onRelease}
      >
        {releasing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
        Log out
      </Button>
    </div>
  );
}

function DeviceSection({
  title,
  subtitle,
  icon: Icon,
  accent,
  capacity,
  sessions,
  emptyMessage,
  onRelease,
  releasingId,
}: {
  title: string;
  subtitle: string;
  icon: typeof Monitor;
  accent: string;
  capacity: number;
  sessions: DeviceSessionRow[];
  emptyMessage: string;
  onRelease: (sessionId: string, displayName: string) => void;
  releasingId: string | null;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', accent)}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
      </div>

      {sessions.length ? (
        <div className="space-y-3">
          {sessions.map((session) => (
            <SessionCard
              key={session.session_id}
              session={session}
              releasing={releasingId === session.session_id}
              onRelease={() => onRelease(session.session_id, session.display_name)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">{emptyMessage}</p>
          <p className="mt-1 text-xs text-slate-500">
            {capacity > 0
              ? `${capacity} ${title.toLowerCase()} entitled — all free right now.`
              : 'Add capacity under Branch add-ons to enable this device type.'}
          </p>
        </div>
      )}
    </section>
  );
}

function KioskSection({
  branch,
  onDeactivate,
  releasingId,
}: {
  branch: BranchDeviceUsage;
  onDeactivate: (kioskId: string, name: string) => void;
  releasingId: string | null;
}) {
  const { kiosk } = branch;
  const over = Boolean(kiosk.over_capacity || kiosk.in_use > kiosk.capacity);

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <Tablet className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">Self-order kiosks</h3>
          <p className={cn('text-sm', over ? 'font-medium text-rose-700' : 'text-slate-500')}>
            {kiosk.in_use} active · {kiosk.capacity} entitled on your plan
            {over ? ' — over plan limit' : ''}
          </p>
        </div>
      </div>

      {over ? (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          data-testid="kiosk-overage-banner"
        >
          You have more active kiosks than your plan allows. Deactivate unused devices below to free
          slots, or increase capacity under Branch add-ons. New activations stay blocked until you
          are within limit.
        </div>
      ) : null}

      {kiosk.devices.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {kiosk.devices.map((device) => {
            const isActive = device.status === 'active';
            return (
              <div
                key={device.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm"
                data-testid={`kiosk-device-${device.id}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                      <Smartphone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{device.name}</p>
                      <p className="text-xs text-slate-500">
                        Last sync {formatWhen(device.last_sync)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold capitalize',
                      isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {device.status}
                  </span>
                </div>
                {isActive ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                    disabled={releasingId === device.id}
                    onClick={() => onDeactivate(device.id, device.name)}
                  >
                    {releasingId === device.id ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="mr-2 h-4 w-4" />
                    )}
                    Deactivate
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">No kiosks registered for this branch</p>
          <p className="mt-1 text-xs text-slate-500">Set up a kiosk device from your branch settings when ready.</p>
        </div>
      )}
    </section>
  );
}

const OwnerDeviceUsage = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const branchId = owner?.branchId ?? null;
  const activeBranch = owner?.activeBranch ?? null;
  const qc = useQueryClient();
  const [releasingId, setReleasingId] = useState<string | null>(null);

  const usageQuery = useQuery({
    queryKey: ['device-usage', restaurantId],
    queryFn: () => saasBillingApi.getDeviceUsage(restaurantId!),
    enabled: !!restaurantId,
    refetchInterval: 30_000,
  });

  const branchUsage = useMemo(() => {
    if (!usageQuery.data || !branchId) return null;
    return usageQuery.data.find((row) => row.branch_id === branchId) ?? null;
  }, [usageQuery.data, branchId]);

  const releaseMutation = useMutation({
    mutationFn: (payload: {
      branch_id: number;
      device_code: 'pos' | 'kds' | 'kiosk';
      session_id: string;
    }) => saasBillingApi.releaseDeviceSession(restaurantId!, payload),
    onSuccess: (_data, variables) => {
      toast.success(variables.device_code === 'kiosk' ? 'Kiosk deactivated' : 'Session released');
      qc.invalidateQueries({ queryKey: ['device-usage', restaurantId] });
    },
    onError: (error: Error) => toast.error(error.message || 'Could not free this device'),
    onSettled: () => setReleasingId(null),
  });

  const handleRelease = async (
    deviceCode: 'pos' | 'kds',
    sessionId: string,
    displayName: string,
  ) => {
    if (!branchId) return;
    const ok = await confirmAction({
      title: 'Log out this session?',
      description: `This will disconnect ${displayName} from ${deviceCode.toUpperCase()} immediately. They can sign in again if a slot is free.`,
      confirmLabel: 'Log out session',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    setReleasingId(sessionId);
    releaseMutation.mutate({ branch_id: branchId, device_code: deviceCode, session_id: sessionId });
  };

  const handleDeactivateKiosk = async (kioskId: string, name: string) => {
    if (!branchId) return;
    const ok = await confirmAction({
      title: 'Deactivate this kiosk?',
      description: `“${name}” will stop counting against your plan. You can reactivate it later if a slot is free.`,
      confirmLabel: 'Deactivate kiosk',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    setReleasingId(kioskId);
    releaseMutation.mutate({ branch_id: branchId, device_code: 'kiosk', session_id: kioskId });
  };

  const branchLabel = activeBranch?.name ?? branchUsage?.branch_name ?? 'this branch';
  const branchCode = activeBranch?.branch_code ?? branchUsage?.branch_code;

  return (
    <OwnerPanelLayout title="Active devices">
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-orange-100/80 bg-gradient-to-br from-white via-orange-50/40 to-white p-6 shadow-sm">
          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-orange-600">
                <Sparkles className="h-3.5 w-3.5" />
                Live device monitor
              </p>
              <h2 className="mt-3 text-2xl font-bold text-slate-900">{branchLabel}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                See who is on POS, KDS, and kiosks for the branch selected above. Free a forgotten
                session or deactivate an unused kiosk to open a slot for someone else. Counts refresh
                automatically every 30 seconds.
              </p>
              {branchCode ? (
                <p className="mt-2 text-xs font-medium text-slate-500">Branch code · {branchCode}</p>
              ) : null}
            </div>
            <Link
              to="/restaurant-panel/billing/addons"
              className="inline-flex items-center justify-center rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600"
            >
              Manage device capacity
            </Link>
          </div>
        </section>

        {!branchId ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">Select a branch from the menu above</p>
            <p className="mt-1 text-xs text-slate-500">Device usage is shown one branch at a time.</p>
          </div>
        ) : usageQuery.isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : usageQuery.isError ? (
          <div className="rounded-2xl border border-rose-100 bg-rose-50 px-6 py-8 text-center text-sm text-rose-700">
            Could not load device usage. Please refresh the page.
          </div>
        ) : !branchUsage ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No device data for {branchLabel}</p>
            <p className="mt-1 text-xs text-slate-500">This branch may still be setting up devices.</p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <UsageRing
                label="POS in use"
                icon={Monitor}
                accent="bg-sky-50 text-sky-600"
                inUse={branchUsage.pos.in_use}
                capacity={branchUsage.pos.capacity}
                overCapacity={branchUsage.pos.over_capacity}
              />
              <UsageRing
                label="KDS in use"
                icon={ChefHat}
                accent="bg-emerald-50 text-emerald-600"
                inUse={branchUsage.kds.in_use}
                capacity={branchUsage.kds.capacity}
                overCapacity={branchUsage.kds.over_capacity}
              />
              <UsageRing
                label="Kiosks active"
                icon={Tablet}
                accent="bg-violet-50 text-violet-600"
                inUse={branchUsage.kiosk.in_use}
                capacity={branchUsage.kiosk.capacity}
                overCapacity={branchUsage.kiosk.over_capacity}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <DeviceSection
                  title="POS terminals"
                  subtitle="Point-of-sale tablets and registers"
                  icon={Monitor}
                  accent="bg-sky-50 text-sky-600"
                  capacity={branchUsage.pos.capacity}
                  sessions={branchUsage.pos.sessions}
                  emptyMessage="No one is on POS right now"
                  releasingId={releasingId}
                  onRelease={(sessionId, displayName) => void handleRelease('pos', sessionId, displayName)}
                />
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <DeviceSection
                  title="KDS screens"
                  subtitle="Kitchen display sessions"
                  icon={ChefHat}
                  accent="bg-emerald-50 text-emerald-600"
                  capacity={branchUsage.kds.capacity}
                  sessions={branchUsage.kds.sessions}
                  emptyMessage="No one is on KDS right now"
                  releasingId={releasingId}
                  onRelease={(sessionId, displayName) => void handleRelease('kds', sessionId, displayName)}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <KioskSection
                branch={branchUsage}
                releasingId={releasingId}
                onDeactivate={(id, name) => void handleDeactivateKiosk(id, name)}
              />
            </div>
          </>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerDeviceUsage;
