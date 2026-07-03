import type { CheckoutPaymentStatusResponse } from '@/services/checkoutPaymentApi';
import { checkoutPaymentApi } from '@/services/checkoutPaymentApi';
import type { OrderAPI } from '@/types/customer';
import type { TakeawayOrder } from '@/types/order';
import {
  clearPendingCheckoutSession,
  setPendingCheckoutSession,
} from '@/lib/pendingCheckoutSession';

const sleep = (ms: number) => new Promise<void>((resolve) => {
  window.setTimeout(resolve, ms);
});

function waitForOnline(maxWaitMs = 3 * 60 * 1000): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('online', onOnline);
      reject(new Error('offline'));
    }, maxWaitMs);
    const onOnline = () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      resolve();
    };
    window.addEventListener('online', onOnline);
  });
}

function recoveryDelayMs(attempt: number, intervalMs: number): number {
  if (attempt <= 4) return 350;
  if (attempt <= 12) return Math.min(800, intervalMs);
  return intervalMs;
}

export type CheckoutPaymentRecoveryOptions<T> = {
  sessionId: string;
  verify: () => Promise<T>;
  pollStatus?: (sessionId: string) => Promise<CheckoutPaymentStatusResponse>;
  pollRecover?: (sessionId: string) => Promise<T | null>;
  maxAttempts?: number;
  intervalMs?: number;
  totalTimeoutMs?: number;
};

export type RecoveredCheckoutOrder = OrderAPI | TakeawayOrder;

/** Reconcile (fulfill) first, then fall back to lightweight status poll. */
export async function fetchRecoveredCheckoutOrder(
  sessionId: string,
): Promise<RecoveredCheckoutOrder | null> {
  try {
    const reconcileRes = await checkoutPaymentApi.reconcile(sessionId);
    const match =
      reconcileRes.data.reconciled.find((row) => row.session_id === sessionId) ??
      reconcileRes.data.reconciled[0];
    if (match?.order?.order_number) {
      return match.order;
    }
  } catch {
    // reconcile can fail transiently right after connectivity returns
  }

  try {
    const statusRes = await checkoutPaymentApi.status(sessionId);
    if (statusRes.data.paid && statusRes.data.order) {
      return statusRes.data.order;
    }
  } catch {
    // keep polling
  }

  return null;
}

/**
 * Try verify immediately; if that fails, poll until paid or timeout.
 * Waits for connectivity to return when the browser is offline.
 */
export async function confirmCheckoutPaymentWithRecovery<T>({
  sessionId,
  verify,
  pollStatus,
  pollRecover,
  maxAttempts = 45,
  intervalMs = 800,
  totalTimeoutMs = 5 * 60 * 1000,
}: CheckoutPaymentRecoveryOptions<T>): Promise<T> {
  setPendingCheckoutSession(sessionId);
  const deadline = Date.now() + totalTimeoutMs;

  const attemptRecover = async (id: string): Promise<T | null> => {
    if (pollRecover) {
      return pollRecover(id);
    }
    if (pollStatus) {
      const status = await pollStatus(id);
      if (status.paid && status.order) {
        return status.order as T;
      }
      return null;
    }
    const order = await fetchRecoveredCheckoutOrder(id);
    return (order as T | null) ?? null;
  };

  try {
    const result = await verify();
    clearPendingCheckoutSession(sessionId);
    return result;
  } catch {
    let attempts = 0;
    while (Date.now() < deadline && attempts < maxAttempts) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        try {
          await waitForOnline(Math.min(30_000, deadline - Date.now()));
        } catch {
          break;
        }
      }

      try {
        const recovered = await attemptRecover(sessionId);
        if (recovered) {
          clearPendingCheckoutSession(sessionId);
          return recovered;
        }
      } catch {
        // keep trying until deadline
      }

      attempts += 1;
      await sleep(recoveryDelayMs(attempts, intervalMs));
    }
    throw new Error('Payment verification failed');
  }
}
