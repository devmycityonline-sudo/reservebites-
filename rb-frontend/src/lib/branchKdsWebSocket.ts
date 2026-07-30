import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken } from '@/lib/auth';
import { fetchWsTicket } from '@/lib/wsTicket';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

export type KdsAggregateTile = {
  batch_id: number;
  display_name: string;
  menu_item_id: number;
  variant_id: number | null;
  quantity: number;
  channel_breakdown: Record<string, number>;
  order_ids: number[];
  item_ids: number[];
  status: 'open' | 'preparing' | 'ready' | 'closed';
  started_at: string | null;
  oldest_item_at: string | null;
  special_instructions: string;
};

export type KdsMenuItemAvailability = {
  id: number;
  name: string;
  is_available: boolean;
  branch: number;
  category: number;
};

export type BranchKdsWsPayload = {
  type: 'kds.branch_update';
  event: string;
  restaurant_id: number;
  branch_id: number;
  order_id?: number | null;
  amend_number?: number | null;
  aggregates?: KdsAggregateTile[] | null;
  menu_item?: KdsMenuItemAvailability | null;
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

export function buildBranchKdsWebSocketUrl(
  restaurantId: number,
  branchId: number,
  ticket: string,
): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ ticket });
  return `${base}/ws/restaurants/${restaurantId}/branches/${branchId}/kds/?${params.toString()}`;
}

export function parseBranchKdsWsMessage(raw: string): BranchKdsWsPayload | null {
  try {
    const data = JSON.parse(raw) as BranchKdsWsPayload;
    if (data?.type !== 'kds.branch_update') return null;
    return data;
  } catch {
    return null;
  }
}

export type BranchKdsLiveUpdatesOptions = {
  restaurantId: number;
  branchId: number;
  enabled?: boolean;
  onUpdate: (payload: BranchKdsWsPayload) => void;
  onFallback?: () => void;
};

export function subscribeBranchKdsLiveUpdates({
  restaurantId,
  branchId,
  enabled = true,
  onUpdate,
  onFallback,
}: BranchKdsLiveUpdatesOptions): {
  usePollingFallback: boolean;
  close: () => void;
} {
  const accessToken = getAccessToken();
  let closed = false;
  let usePollingFallback = !enabled || !restaurantId || !branchId || !accessToken;
  let socket: WebSocket | null = null;

  const triggerFallback = () => {
    if (closed || usePollingFallback) return;
    usePollingFallback = true;
    onFallback?.();
  };

  if (!usePollingFallback && accessToken) {
    void (async () => {
      try {
        const ticket = await fetchWsTicket(accessToken);
        if (!ticket || closed) {
          triggerFallback();
          return;
        }
        socket = new WebSocket(buildBranchKdsWebSocketUrl(restaurantId, branchId, ticket));
        socket.onmessage = (event) => {
          const payload = parseBranchKdsWsMessage(String(event.data));
          if (payload) onUpdate(payload);
        };
        socket.onerror = () => triggerFallback();
        socket.onclose = () => {
          if (!closed) triggerFallback();
        };
      } catch {
        triggerFallback();
      }
    })();
  }

  return {
    usePollingFallback,
    close: () => {
      closed = true;
      socket?.close();
    },
  };
}
