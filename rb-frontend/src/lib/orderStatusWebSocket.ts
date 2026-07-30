import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken, isOwnerPortalPath } from '@/lib/auth';
import { getStaffAccessToken } from '@/lib/staffAuth';
import { fetchWsTicket } from '@/lib/wsTicket';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

export type OrderStatusWsPayload = {
  type: 'order.status_update';
  order_id: number;
  order_number: string;
  branch_id?: number;
  service_type?: string;
  status: string;
  old_status?: string;
  updated_at: string | null;
  estimated_ready_at?: string | null;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  cancelled_reason?: string;
  rejection_reason?: string;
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

export function getOrderStatusLiveAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname;
  if (pathname.startsWith('/restaurant-staff')) {
    return getStaffAccessToken() ?? getAccessToken();
  }
  if (isOwnerPortalPath(pathname)) {
    return getAccessToken();
  }
  return getAccessToken();
}

export function buildOrderStatusWebSocketUrl(orderId: number, ticket: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ ticket });
  return `${base}/ws/orders/${orderId}/?${params.toString()}`;
}

export function buildBranchOrderStatusWebSocketUrl(branchId: number, ticket: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ ticket });
  return `${base}/ws/branches/${branchId}/orders/?${params.toString()}`;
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
  const accessToken = getOrderStatusLiveAccessToken();
  let closed = false;
  const state = {
    usePollingFallback: !enabled || uniqueIds.length === 0 || !accessToken,
  };

  const sockets: WebSocket[] = [];

  const triggerFallback = () => {
    if (closed || state.usePollingFallback) return;
    state.usePollingFallback = true;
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

  if (!state.usePollingFallback && accessToken) {
    void (async () => {
      let openedCount = 0;
      let failed = false;

      for (const orderId of uniqueIds) {
        if (closed) return;
        try {
          const ticket = await fetchWsTicket(accessToken);
          if (!ticket || closed) {
            failed = true;
            triggerFallback();
            return;
          }
          const socket = new WebSocket(buildOrderStatusWebSocketUrl(orderId, ticket));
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
          return;
        }
      }

      if (!closed && sockets.length === 0) {
        state.usePollingFallback = true;
        onFallback?.();
      }
    })();
  }

  const close = () => {
    closed = true;
    closeSockets();
  };

  return {
    get usePollingFallback() {
      return state.usePollingFallback;
    },
    close,
  };
}

export type BranchOrderLiveUpdatesOptions = {
  branchId: number;
  enabled?: boolean;
  onUpdate: (payload: OrderStatusWsPayload) => void;
  onFallback?: () => void;
};

/**
 * Subscribe to branch-wide order status updates for owner/KDS screens.
 */
export function subscribeBranchOrderLiveUpdates({
  branchId,
  enabled = true,
  onUpdate,
  onFallback,
}: BranchOrderLiveUpdatesOptions): {
  usePollingFallback: boolean;
  close: () => void;
} {
  const accessToken = getOrderStatusLiveAccessToken();
  let closed = false;
  const state = {
    usePollingFallback: !enabled || branchId <= 0 || !accessToken,
  };
  let socket: WebSocket | null = null;

  const triggerFallback = () => {
    if (closed || state.usePollingFallback) return;
    state.usePollingFallback = true;
    onFallback?.();
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
  };

  if (!state.usePollingFallback && accessToken) {
    void (async () => {
      try {
        const ticket = await fetchWsTicket(accessToken);
        if (!ticket || closed) {
          triggerFallback();
          return;
        }
        socket = new WebSocket(buildBranchOrderStatusWebSocketUrl(branchId, ticket));
        socket.onmessage = (event) => {
          const payload = parseOrderStatusWsMessage(String(event.data));
          if (payload) onUpdate(payload);
        };
        socket.onerror = () => {
          triggerFallback();
        };
        socket.onclose = () => {
          if (!closed) triggerFallback();
        };
      } catch {
        state.usePollingFallback = true;
        onFallback?.();
      }
    })();
  }

  const close = () => {
    closed = true;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
  };

  return {
    get usePollingFallback() {
      return state.usePollingFallback;
    },
    close,
  };
}
