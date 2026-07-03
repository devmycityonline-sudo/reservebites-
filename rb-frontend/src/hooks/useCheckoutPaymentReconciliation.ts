import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAuth } from '@/context/AuthContext';
import { fetchRecoveredCheckoutOrder } from '@/lib/checkoutPaymentRecovery';
import {
  clearPendingCheckoutSession,
  getPendingCheckoutSession,
} from '@/lib/pendingCheckoutSession';

const POLL_MS = 900;
const BURST_DELAYS_MS = [0, 250, 600];

function trackingPathForOrder(order: { order_number: string; service_type?: string }) {
  const serviceType = order.service_type || '';
  if (serviceType === 'takeaway' || serviceType === 'drive_through') {
    return `/pickup-tracking/${order.order_number}`;
  }
  return `/order-tracking/${order.order_number}`;
}

export function useCheckoutPaymentReconciliation() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const runningRef = useRef(false);
  const recoveredSessionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    let intervalId: number | undefined;
    const burstTimers: number[] = [];

    const completeRecovery = (sessionId: string, order: { order_number: string; service_type?: string }) => {
      if (recoveredSessionRef.current === sessionId) return;
      recoveredSessionRef.current = sessionId;
      clearPendingCheckoutSession(sessionId);
      toast.success(`Payment confirmed — order ${order.order_number} is on its way.`);
      navigate(trackingPathForOrder(order));
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
        intervalId = undefined;
      }
    };

    const tryRecover = async () => {
      if (cancelled || runningRef.current) return;

      const pending = getPendingCheckoutSession();
      if (!pending) {
        recoveredSessionRef.current = null;
        return;
      }
      if (recoveredSessionRef.current === pending.sessionId) return;

      runningRef.current = true;
      try {
        const order = await fetchRecoveredCheckoutOrder(pending.sessionId);
        if (order?.order_number) {
          completeRecovery(pending.sessionId, order);
        }
      } catch {
        // next poll / online burst will retry
      } finally {
        runningRef.current = false;
      }
    };

    const scheduleBurst = () => {
      for (const delay of BURST_DELAYS_MS) {
        burstTimers.push(window.setTimeout(() => void tryRecover(), delay));
      }
    };

    void tryRecover();
    scheduleBurst();

    intervalId = window.setInterval(() => {
      if (!getPendingCheckoutSession()) {
        if (intervalId !== undefined) {
          window.clearInterval(intervalId);
          intervalId = undefined;
        }
        return;
      }
      void tryRecover();
    }, POLL_MS);

    window.addEventListener('online', scheduleBurst);

    return () => {
      cancelled = true;
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
      for (const timer of burstTimers) {
        window.clearTimeout(timer);
      }
      window.removeEventListener('online', scheduleBurst);
    };
  }, [isAuthenticated, navigate]);
}
