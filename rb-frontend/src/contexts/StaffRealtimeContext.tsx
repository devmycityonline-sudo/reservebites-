import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Outlet } from 'react-router-dom';
import { toast } from 'sonner';

import { StaffWaiterCallBanner } from '@/components/staff/StaffWaiterCallBanner';
import {
  subscribeStaffPersonalRealtime,
  type StaffPersonalSocketStatus,
  type StaffPersonalWsPayload,
} from '@/lib/staffPersonalWebSocket';
import { playWalkInChime } from '@/lib/walkinAlerts';
import {
  fetchUnreadWaiterCalledNotifications,
  markStaffNotificationRead,
  waiterCallFromNotification,
  type ActiveWaiterCall,
} from '@/services/staffNotificationsApi';

type StaffRealtimeContextValue = {
  status: StaffPersonalSocketStatus;
  lastEvent: StaffPersonalWsPayload | null;
  activeWaiterCalls: ActiveWaiterCall[];
  acknowledgeWaiterCall: (notificationId: number) => Promise<void>;
};

const StaffRealtimeContext = createContext<StaffRealtimeContextValue | null>(null);

function upsertCall(prev: ActiveWaiterCall[], next: ActiveWaiterCall): ActiveWaiterCall[] {
  const without = prev.filter((c) => c.notificationId !== next.notificationId);
  return [next, ...without].sort(
    (a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime(),
  );
}

function mergeRecoveredCalls(
  prev: ActiveWaiterCall[],
  recovered: ActiveWaiterCall[],
): ActiveWaiterCall[] {
  const prevById = new Map(prev.map((c) => [c.notificationId, c]));
  return recovered
    .map((r) => {
      const existing = prevById.get(r.notificationId);
      if (!existing) return r;
      return {
        ...r,
        tableId: existing.tableId ?? r.tableId,
        tableNumber: existing.tableNumber !== '?' ? existing.tableNumber : r.tableNumber,
        restaurantName: existing.restaurantName ?? r.restaurantName,
        branchName: existing.branchName ?? r.branchName,
      };
    })
    .sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime());
}

function callFromWaiterCalledPayload(payload: StaffPersonalWsPayload): ActiveWaiterCall | null {
  if (payload.type !== 'waiter_called') return null;
  const notificationId = Number(payload.notification_id);
  if (!Number.isFinite(notificationId) || notificationId <= 0) return null;
  const tableNumber =
    typeof payload.table_number === 'string' || typeof payload.table_number === 'number'
      ? String(payload.table_number)
      : '?';
  const tableIdRaw = Number(payload.table_id);
  return {
    notificationId,
    tableId: Number.isFinite(tableIdRaw) ? tableIdRaw : null,
    tableNumber,
    calledAt:
      typeof payload.called_at === 'string' ? payload.called_at : new Date().toISOString(),
    restaurantName:
      typeof payload.restaurant_name === 'string' ? payload.restaurant_name : undefined,
    branchName: typeof payload.branch_name === 'string' ? payload.branch_name : undefined,
  };
}

/**
 * Shell-level staff realtime: one WS for the authenticated staff session.
 * Mount as a React Router layout route under StaffRequireAuth.
 */
export function StaffRealtimeProvider({ children }: { children?: ReactNode }) {
  const [status, setStatus] = useState<StaffPersonalSocketStatus>('closed');
  const [lastEvent, setLastEvent] = useState<StaffPersonalWsPayload | null>(null);
  const [activeWaiterCalls, setActiveWaiterCalls] = useState<ActiveWaiterCall[]>([]);
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const syncInFlight = useRef(false);
  /** Avoid reconnect refetch re-adding a call while mark-read is in flight. */
  const pendingDismissIds = useRef(new Set<number>());

  const syncUnreadWaiterCalls = useCallback(async () => {
    if (syncInFlight.current) return;
    syncInFlight.current = true;
    try {
      const unread = await fetchUnreadWaiterCalledNotifications();
      const recovered = unread
        .map(waiterCallFromNotification)
        .filter((c) => !pendingDismissIds.current.has(c.notificationId));
      setActiveWaiterCalls((prev) => mergeRecoveredCalls(prev, recovered));
    } catch {
      // Keep existing local banner state if refetch fails.
    } finally {
      syncInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void syncUnreadWaiterCalls();
  }, [syncUnreadWaiterCalls]);

  useEffect(() => {
    const subscription = subscribeStaffPersonalRealtime({
      enabled: true,
      onStatus: (next) => {
        setStatus(next);
        if (next === 'open') {
          void syncUnreadWaiterCalls();
        }
      },
      onMessage: (payload) => {
        setLastEvent(payload);
        if (payload.type !== 'waiter_called') return;
        const call = callFromWaiterCalledPayload(payload);
        if (!call) {
          void syncUnreadWaiterCalls();
          return;
        }
        setActiveWaiterCalls((prev) => upsertCall(prev, call));
        playWalkInChime({ double: true });
        toast.message(`Table ${call.tableNumber} needs a waiter`, {
          description: call.branchName
            ? `${call.branchName} · assistance requested`
            : 'Assistance requested',
        });
      },
    });
    return () => subscription.close();
  }, [syncUnreadWaiterCalls]);

  const acknowledgeWaiterCall = useCallback(
    async (notificationId: number) => {
      setAcknowledgingId(notificationId);
      pendingDismissIds.current.add(notificationId);
      setActiveWaiterCalls((prev) => prev.filter((c) => c.notificationId !== notificationId));
      try {
        await markStaffNotificationRead(notificationId);
        pendingDismissIds.current.delete(notificationId);
      } catch {
        pendingDismissIds.current.delete(notificationId);
        toast.error('Could not dismiss alert — try again');
        void syncUnreadWaiterCalls();
      } finally {
        setAcknowledgingId(null);
      }
    },
    [syncUnreadWaiterCalls],
  );

  const value = useMemo(
    () => ({ status, lastEvent, activeWaiterCalls, acknowledgeWaiterCall }),
    [status, lastEvent, activeWaiterCalls, acknowledgeWaiterCall],
  );

  return (
    <StaffRealtimeContext.Provider value={value}>
      {children ?? <Outlet />}
      <StaffWaiterCallBanner
        calls={activeWaiterCalls}
        acknowledgingId={acknowledgingId}
        onAcknowledge={(id) => {
          void acknowledgeWaiterCall(id);
        }}
      />
    </StaffRealtimeContext.Provider>
  );
}

export function useStaffRealtime(): StaffRealtimeContextValue {
  const ctx = useContext(StaffRealtimeContext);
  if (!ctx) {
    throw new Error('useStaffRealtime must be used within StaffRealtimeProvider');
  }
  return ctx;
}

/** Safe for pages that may render outside the provider (returns null). */
export function useStaffRealtimeOptional(): StaffRealtimeContextValue | null {
  return useContext(StaffRealtimeContext);
}
