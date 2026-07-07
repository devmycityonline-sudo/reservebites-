import { useEffect, useRef, useState } from 'react';

import {
  subscribeBranchOrderLiveUpdates,
  type OrderStatusWsPayload,
} from '@/lib/orderStatusWebSocket';

export function useBranchOrderLiveUpdates(options: {
  branchId: number | null | undefined;
  enabled?: boolean;
  pollIntervalMs: number;
  onUpdate: (payload: OrderStatusWsPayload) => void;
}): { usePollingFallback: boolean; pollIntervalMs: number | false } {
  const { branchId, enabled = true, pollIntervalMs, onUpdate } = options;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const [usePollingFallback, setUsePollingFallback] = useState(
    () => !enabled || !branchId,
  );

  useEffect(() => {
    if (!enabled || !branchId) {
      setUsePollingFallback(true);
      return;
    }

    setUsePollingFallback(false);
    const subscription = subscribeBranchOrderLiveUpdates({
      branchId,
      enabled,
      onUpdate: (payload) => onUpdateRef.current(payload),
      onFallback: () => setUsePollingFallback(true),
    });

    if (subscription.usePollingFallback) {
      setUsePollingFallback(true);
    }

    return () => subscription.close();
  }, [enabled, branchId]);

  return {
    usePollingFallback,
    pollIntervalMs: usePollingFallback ? pollIntervalMs : false,
  };
}
