import { getApiBaseUrl } from '@/lib/apiConfig';
import { getAccessToken } from '@/lib/auth';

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

export function buildSupportTicketWebSocketUrl(ticketId: number, token: string): string {
  const base = stripTrailingSlash(getWebSocketBaseUrl());
  const params = new URLSearchParams({ token });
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
  const token = getAccessToken();
  let closed = false;
  let opened = false;
  let usePollingFallback = !enabled || ticketId <= 0 || !token;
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

  if (!usePollingFallback) {
    try {
      socket = new WebSocket(buildSupportTicketWebSocketUrl(ticketId, token));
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
  }

  return { usePollingFallback, close };
}
