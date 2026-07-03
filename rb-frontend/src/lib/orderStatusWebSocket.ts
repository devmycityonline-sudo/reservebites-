import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken } from '@/lib/auth';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

export type OrderStatusWsPayload = {
  type: 'order.status_update';
  order_id: number;
  order_number: string;
  status: string;
  old_status?: string;
  updated_at: string | null;
  estimated_ready_at?: string | null;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  assigned_at?: string | null;
};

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

export function buildOrderStatusWebSocketUrl(orderId: number, token: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ token });
  return `${base}/ws/orders/${orderId}/?${params.toString()}`;
}

export function parseOrderStatusWsMessage(raw: string): OrderStatusWsPayload | null {
  try {
    const data = JSON.parse(raw) as OrderStatusWsPayload;
    if (data?.type !== 'order.status_update' || typeof data.order_id !== 'number') {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export type OrderStatusLiveUpdatesOptions = {
  orderIds: number[];
  enabled?: boolean;
  onUpdate: (payload: OrderStatusWsPayload) => void;
  onFallback?: () => void;
};

/**
 * Subscribe to order status WebSocket groups. Falls back when WS cannot connect
 * or drops (caller should enable polling when `usePollingFallback` is true).
 */
export function subscribeOrderStatusLiveUpdates({
  orderIds,
  enabled = true,
  onUpdate,
  onFallback,
}: OrderStatusLiveUpdatesOptions): {
  usePollingFallback: boolean;
  close: () => void;
} {
  const uniqueIds = [...new Set(orderIds.filter((id) => id > 0))];
  const token = getAccessToken();
  let closed = false;
  let usePollingFallback = !enabled || uniqueIds.length === 0 || !token;

  const sockets: WebSocket[] = [];

  const triggerFallback = () => {
    if (closed || usePollingFallback) return;
    usePollingFallback = true;
    onFallback?.();
    closeSockets();
  };

  const closeSockets = () => {
    for (const socket of sockets) {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        socket.close();
      }
    }
    sockets.length = 0;
  };

  if (!usePollingFallback) {
    let openedCount = 0;
    let failed = false;

    for (const orderId of uniqueIds) {
      try {
        const socket = new WebSocket(buildOrderStatusWebSocketUrl(orderId, token));
        sockets.push(socket);

        socket.onopen = () => {
          openedCount += 1;
        };

        socket.onmessage = (event) => {
          const payload = parseOrderStatusWsMessage(String(event.data));
          if (payload) onUpdate(payload);
        };

        socket.onerror = () => {
          failed = true;
          triggerFallback();
        };

        socket.onclose = () => {
          if (!closed && !failed && openedCount > 0) {
            triggerFallback();
          }
        };
      } catch {
        failed = true;
        triggerFallback();
        break;
      }
    }

    if (sockets.length === 0) {
      usePollingFallback = true;
      onFallback?.();
    }
  }

  const close = () => {
    closed = true;
    closeSockets();
  };

  return { usePollingFallback, close };
}
