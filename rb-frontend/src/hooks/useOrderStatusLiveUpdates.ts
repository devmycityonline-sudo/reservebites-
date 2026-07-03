import { useEffect, useRef, useState } from 'react';

import {
  subscribeOrderStatusLiveUpdates,
  type OrderStatusWsPayload,
} from '@/lib/orderStatusWebSocket';

export function useOrderStatusLiveUpdates(options: {
  orderIds: number[];
  enabled?: boolean;
  pollIntervalMs: number;
  onUpdate: (payload: OrderStatusWsPayload) => void;
}): { usePollingFallback: boolean; pollIntervalMs: number | false } {
  const { orderIds, enabled = true, pollIntervalMs, onUpdate } = options;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const [usePollingFallback, setUsePollingFallback] = useState(
    () => !enabled || orderIds.length === 0,
  );

  useEffect(() => {
    if (!enabled || orderIds.length === 0) {
      setUsePollingFallback(true);
      return;
    }

    setUsePollingFallback(false);
    const subscription = subscribeOrderStatusLiveUpdates({
      orderIds,
      enabled,
      onUpdate: (payload) => onUpdateRef.current(payload),
      onFallback: () => setUsePollingFallback(true),
    });

    if (subscription.usePollingFallback) {
      setUsePollingFallback(true);
    }

    return () => subscription.close();
  }, [enabled, orderIds.join(',')]);

  return {
    usePollingFallback,
    pollIntervalMs: usePollingFallback ? pollIntervalMs : false,
  };
}
