import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken } from '@/lib/auth';
import { fetchWsTicket } from '@/lib/wsTicket';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

export type SupportTicketMessageWsPayload = {
  type: 'ticket.message';
  ticket_id: number;
  message: {
    id: number;
    sender_name: string;
    sender_role: string;
    is_staff: boolean;
    message: string;
    created_at: string | null;
  };
};

export type SupportTicketStatusWsPayload = {
  type: 'ticket.status_update';
  ticket_id: number;
  status: string;
  updated_at: string | null;
};

export type SupportTicketWsPayload = SupportTicketMessageWsPayload | SupportTicketStatusWsPayload;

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

export function buildSupportTicketWebSocketUrl(ticketId: number, ticket: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ ticket });
  return `${base}/ws/support-tickets/${ticketId}/?${params.toString()}`;
}

export function parseSupportTicketWsMessage(raw: string): SupportTicketWsPayload | null {
  try {
    const data = JSON.parse(raw) as SupportTicketWsPayload;
    if (data?.type === 'ticket.message' && typeof data.ticket_id === 'number' && data.message) {
      return data;
    }
    if (data?.type === 'ticket.status_update' && typeof data.ticket_id === 'number') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeSupportTicketLiveUpdates(options: {
  ticketId: number;
  enabled?: boolean;
  onEvent: (payload: SupportTicketWsPayload) => void;
  onConnected?: () => void;
  onFallback?: () => void;
}): { usePollingFallback: boolean; close: () => void } {
  const { ticketId, enabled = true, onEvent, onConnected, onFallback } = options;
  const accessToken = getAccessToken();
  let closed = false;
  let opened = false;
  let usePollingFallback = !enabled || ticketId <= 0 || !accessToken;
  let socket: WebSocket | null = null;

  const triggerFallback = () => {
    if (closed || usePollingFallback) return;
    usePollingFallback = true;
    onFallback?.();
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
  };

  const close = () => {
    closed = true;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
  };

  if (!usePollingFallback && accessToken) {
    void (async () => {
      try {
        const ticket = await fetchWsTicket(accessToken);
        if (!ticket || closed) {
          triggerFallback();
          return;
        }
        socket = new WebSocket(buildSupportTicketWebSocketUrl(ticketId, ticket));
        socket.onopen = () => {
          if (closed) {
            socket?.close();
            return;
          }
          opened = true;
          usePollingFallback = false;
          onConnected?.();
        };
        socket.onmessage = (event) => {
          const payload = parseSupportTicketWsMessage(String(event.data));
          if (payload) onEvent(payload);
        };
        socket.onerror = () => {
          triggerFallback();
        };
        socket.onclose = () => {
          if (!closed && opened) {
            triggerFallback();
          }
        };
      } catch {
        usePollingFallback = true;
        onFallback?.();
      }
    })();
  }

  return { usePollingFallback, close };
}
