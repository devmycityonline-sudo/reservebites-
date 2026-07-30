import { getApiBaseUrl } from '@/lib/apiConfig';

/**
 * Exchange a Bearer JWT for a one-time WebSocket ticket (30s TTL, single-use).
 * Prefer this over putting the JWT in the WS URL query string.
 */
export async function fetchWsTicket(accessToken: string): Promise<string | null> {
  if (!accessToken) return null;
  try {
    const base = getApiBaseUrl().replace(/\/$/, '');
    const response = await fetch(`${base}/api/ws-ticket/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: '{}',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { ticket?: string };
    return typeof data.ticket === 'string' && data.ticket.length > 0 ? data.ticket : null;
  } catch {
    return null;
  }
}
