import { getApiBaseUrl } from '@/lib/apiConfig';
import { getStaffAccessToken } from '@/lib/staffAuth';
import { fetchWsTicket } from '@/lib/wsTicket';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

export function getWebSocketBaseUrl(): string {
  const apiBase = getApiBaseUrl();
  if (apiBase.startsWith('https://')) {
    return `wss://${apiBase.slice('https://'.length)}`;
  }
  if (apiBase.startsWith('http://')) {
    return `ws://${apiBase.slice('http://'.length)}`;
  }
  return stripTrailingSlash(apiBase).replace(/^http/, 'ws');
}

export type StaffPersonalWsPayload =
  | { type: 'staff.connected'; user_id: number }
  | { type: 'staff.ping'; message: string; sent_at: string; user_id: number }
  | { type: 'waiter_called'; [key: string]: unknown }
  | { type: string; [key: string]: unknown };

export function buildStaffPersonalWebSocketUrl(ticket: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ ticket });
  return `${base}/ws/staff/me/?${params.toString()}`;
}

export function parseStaffPersonalWsMessage(raw: string): StaffPersonalWsPayload | null {
  try {
    const data = JSON.parse(raw) as StaffPersonalWsPayload;
    if (!data || typeof data.type !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}

export type StaffPersonalSocketStatus = 'connecting' | 'open' | 'closed' | 'error';

export type SubscribeStaffPersonalOptions = {
  enabled?: boolean;
  onMessage: (payload: StaffPersonalWsPayload) => void;
  onStatus?: (status: StaffPersonalSocketStatus) => void;
};

/**
 * Keep a single staff personal WebSocket alive with exponential backoff reconnect.
 * Intended to run once at the staff app shell for the whole session.
 */
export function subscribeStaffPersonalRealtime({
  enabled = true,
  onMessage,
  onStatus,
}: SubscribeStaffPersonalOptions): { close: () => void } {
  let closed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const clearReconnect = () => {
    if (reconnectTimer != null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const setStatus = (status: StaffPersonalSocketStatus) => {
    onStatus?.(status);
  };

  const connect = () => {
    if (closed || !enabled) return;
    const accessToken = getStaffAccessToken();
    if (!accessToken) {
      setStatus('closed');
      return;
    }

    clearReconnect();
    setStatus('connecting');

    void (async () => {
      try {
        const ticket = await fetchWsTicket(accessToken);
        if (!ticket || closed) {
          setStatus('error');
          scheduleReconnect();
          return;
        }
        socket = new WebSocket(buildStaffPersonalWebSocketUrl(ticket));
      } catch {
        setStatus('error');
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        attempt = 0;
        setStatus('open');
      };

      socket.onmessage = (event) => {
        const payload = parseStaffPersonalWsMessage(String(event.data));
        if (payload) onMessage(payload);
      };

      socket.onerror = () => {
        setStatus('error');
      };

      socket.onclose = () => {
        socket = null;
        if (closed) {
          setStatus('closed');
          return;
        }
        setStatus('closed');
        scheduleReconnect();
      };
    })();
  };

  const scheduleReconnect = () => {
    if (closed) return;
    clearReconnect();
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
    attempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const close = () => {
    closed = true;
    clearReconnect();
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
    setStatus('closed');
  };

  if (enabled) {
    connect();
  }

  return { close };
}
