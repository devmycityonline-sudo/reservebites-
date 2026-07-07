import { useEffect, useRef, useState } from 'react';

import {
  subscribeBranchKdsLiveUpdates,
  type BranchKdsWsPayload,
} from '@/lib/branchKdsWebSocket';

export function useBranchKdsLiveUpdates(options: {
  restaurantId: number | null | undefined;
  branchId: number | null | undefined;
  enabled?: boolean;
  pollIntervalMs: number;
  onUpdate: (payload: BranchKdsWsPayload) => void;
}): { usePollingFallback: boolean; pollIntervalMs: number | false } {
  const { restaurantId, branchId, enabled = true, pollIntervalMs, onUpdate } = options;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const [usePollingFallback, setUsePollingFallback] = useState(
    () => !enabled || !restaurantId || !branchId,
  );

  useEffect(() => {
    if (!enabled || !restaurantId || !branchId) {
      setUsePollingFallback(true);
      return;
    }

    setUsePollingFallback(false);
    const subscription = subscribeBranchKdsLiveUpdates({
      restaurantId,
      branchId,
      enabled,
      onUpdate: (payload) => onUpdateRef.current(payload),
      onFallback: () => setUsePollingFallback(true),
    });

    if (subscription.usePollingFallback) {
      setUsePollingFallback(true);
    }

    return () => subscription.close();
  }, [enabled, restaurantId, branchId]);

  return {
    usePollingFallback,
    pollIntervalMs: usePollingFallback ? pollIntervalMs : false,
  };
}
