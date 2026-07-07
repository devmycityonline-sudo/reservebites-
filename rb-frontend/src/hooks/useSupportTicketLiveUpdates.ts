import { useEffect, useRef, useState } from 'react';

import {
  subscribeSupportTicketLiveUpdates,
  type SupportTicketWsPayload,
} from '@/lib/supportTicketWebSocket';

export function useSupportTicketLiveUpdates(options: {
  ticketId: number | null;
  enabled?: boolean;
  pollIntervalMs: number;
  onEvent: (payload: SupportTicketWsPayload) => void;
  onPoll?: () => void;
}): { usePollingFallback: boolean } {
  const { ticketId, enabled = true, pollIntervalMs, onEvent, onPoll } = options;
  const onEventRef = useRef(onEvent);
  const onPollRef = useRef(onPoll);
  onEventRef.current = onEvent;
  onPollRef.current = onPoll;

  const [usePollingFallback, setUsePollingFallback] = useState(true);

  useEffect(() => {
    if (!enabled || ticketId == null) {
      setUsePollingFallback(true);
      return;
    }

    setUsePollingFallback(true);
    const subscription = subscribeSupportTicketLiveUpdates({
      ticketId,
      enabled,
      onEvent: (payload) => onEventRef.current(payload),
      onConnected: () => setUsePollingFallback(false),
      onFallback: () => setUsePollingFallback(true),
    });

    if (subscription.usePollingFallback) {
      setUsePollingFallback(true);
    }

    return () => subscription.close();
  }, [enabled, ticketId]);

  useEffect(() => {
    if (!enabled || ticketId == null || !usePollingFallback) return;

    const timer = window.setInterval(() => {
      onPollRef.current?.();
    }, pollIntervalMs);

    return () => window.clearInterval(timer);
  }, [enabled, ticketId, pollIntervalMs, usePollingFallback]);

  return { usePollingFallback };
}
