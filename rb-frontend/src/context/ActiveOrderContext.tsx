import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/context/AuthContext';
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
  const { isAuthenticated } = useAuth();
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);

  const fetchActiveOrder = useCallback(async () => {
    if (!isAuthenticated) {
      setActiveOrder(null);
      return;
    }
    try {
      const data = await ordersApi.getActiveOrder();
      if (isActiveOrderPayload(data)) {
        setActiveOrder(data);
      } else {
        setActiveOrder(null);
      }
    } catch {
      setActiveOrder(null);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void fetchActiveOrder();
    if (!isAuthenticated) return;
    const interval = window.setInterval(() => void fetchActiveOrder(), 30_000);
    return () => window.clearInterval(interval);
  }, [fetchActiveOrder, isAuthenticated]);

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
