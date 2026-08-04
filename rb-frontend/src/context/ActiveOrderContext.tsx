import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';

import { useAuth } from '@/context/AuthContext';

import { useCheckoutPaymentReconciliation } from '@/hooks/useCheckoutPaymentReconciliation';
import { useOrderStatusLiveUpdates } from '@/hooks/useOrderStatusLiveUpdates';

import { isAdminPath, isDeliveryAgentPath, isOwnerPortalPath } from '@/lib/auth';
import { isKioskRoute } from '@/lib/kioskAuth';
import { ordersApi, type ActiveOrder } from '@/services/ordersApi';

interface ActiveOrderContextType {
  activeOrder: ActiveOrder | null;
  refreshActiveOrder: () => void;
}

const ActiveOrderContext = createContext<ActiveOrderContextType>({
  activeOrder: null,
  refreshActiveOrder: () => {},
});

function isActiveOrderPayload(data: unknown): data is ActiveOrder {
  return (
    typeof data === 'object' &&
    data !== null &&
    'order_number' in data &&
    typeof (data as ActiveOrder).order_number === 'string' &&
    (data as ActiveOrder).order_number.length > 0
  );
}

export function ActiveOrderProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const onKioskRoute = isKioskRoute(pathname);
  const onAdminRoute = isAdminPath(pathname);
  const onOwnerOrStaffPanel = isOwnerPortalPath(pathname) || isDeliveryAgentPath(pathname);
  const { isAuthenticated } = useAuth();
  useCheckoutPaymentReconciliation();
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [fetchFailures, setFetchFailures] = useState(0);

  const fetchActiveOrder = useCallback(async () => {
    // Customer endpoint — skip on owner/staff/delivery portals.
    if (!isAuthenticated || onKioskRoute || onAdminRoute || onOwnerOrStaffPanel) {
      setActiveOrder(null);
      setFetchFailures(0);
      return;
    }
    try {
      const data = await ordersApi.getActiveOrder();
      if (isActiveOrderPayload(data)) {
        setActiveOrder(data);
      } else {
        setActiveOrder(null);
      }
      setFetchFailures(0);
    } catch {
      setActiveOrder(null);
      setFetchFailures((count) => Math.min(count + 1, 4));
    }
  }, [isAuthenticated, onKioskRoute, onAdminRoute, onOwnerOrStaffPanel]);

  const { pollIntervalMs } = useOrderStatusLiveUpdates({
    orderIds: activeOrder?.id ? [activeOrder.id] : [],
    enabled: Boolean(isAuthenticated && activeOrder?.id),
    pollIntervalMs: 30_000,
    onUpdate: (payload) => {
      setActiveOrder((current) => {
        if (!current || current.id !== payload.order_id) return current;
        return {
          ...current,
          status: payload.status,
        };
      });
    },
  });

  const effectivePollInterval = useMemo(() => {
    if (!isAuthenticated) return false;
    const base = pollIntervalMs || 30_000;
    if (fetchFailures === 0) return base;
    return Math.min(base * 2 ** fetchFailures, 120_000);
  }, [fetchFailures, isAuthenticated, pollIntervalMs]);

  useEffect(() => {
    void fetchActiveOrder();

    if (!isAuthenticated || !effectivePollInterval) return;
    const interval = window.setInterval(() => void fetchActiveOrder(), effectivePollInterval);
    return () => window.clearInterval(interval);
  }, [fetchActiveOrder, effectivePollInterval, isAuthenticated]);

  return (
    <ActiveOrderContext.Provider
      value={{ activeOrder, refreshActiveOrder: fetchActiveOrder }}
    >
      {children}
    </ActiveOrderContext.Provider>
  );
}

export function useActiveOrder() {
  return useContext(ActiveOrderContext);
}
